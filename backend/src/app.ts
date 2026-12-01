import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import profileRoutes from "./modules/profile/profile.routes";
import modulesRoutes from "./modules/modulo/modulo.routes";
import courseRoutes from "./modules/course/course.routes";
import enrollmentRoutes from "./modules/enrollment/enrollment.routes";
import quizRoutes from "./modules/quiz/quiz.routes";
import quizAttemptRoutes from "./modules/quizAttempt/quizAttempt.routes";
import simulationRoutes from "./modules/simulation/simulation.routes";
import simulationAttemptRoutes from "./modules/simulationAttempt/simuAttempt.routes";
import regulationRoutes from "./modules/regulation/regulation.routes";
import openaiRoutes from "./modules/openai/openai.routes";
import superadminRoutes from "./modules/superadmin/superadmin.routes";
import { requireAuth } from "./middleware/auth.middleware";
import { errorHandler } from "./middleware/error.middleware";

const app = express();

// Trust first proxy (Azure Container Apps Envoy ingress) so rate limit uses real client IP
app.set("trust proxy", 1);

// Hide Express fingerprint and apply hardened HTTP security headers (HSTS, CSP, X-Content-Type-Options, etc.)
app.disable("x-powered-by");
app.use(helmet());

// Restricted CORS allowlist (configured via FRONTEND_URL env var, with safe local + Azure defaults)
const defaultOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "https://aura-frontend.politesea-f627dee6.westus.azurecontainerapps.io",
];

const configuredOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

const allowedOrigins = Array.from(new Set([...defaultOrigins, ...configuredOrigins]));

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without Origin header (health probes, server-to-server, curl/Postman)
      if (!origin) return callback(null, true);
      const normalizedOrigin = origin.replace(/\/$/, "");
      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      const corsError: any = new Error("Not allowed by CORS");
      corsError.statusCode = 403;
      return callback(corsError);
    },
    credentials: true,
  })
);

// Global rate limit: 300 req / 15 min per IP (configurable via RATE_LIMIT_MAX; skips /health probe)
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX) || 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path.startsWith("/health"),
  message: { error: "Too many requests, please try again later." },
});
app.use(globalLimiter);

// Strict rate limit for OpenAI generation: 10 req / hour per authenticated user (IPv6-safe IP fallback)
const openaiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: Number(process.env.OPENAI_RATE_LIMIT_MAX) || 10,
  keyGenerator: (req: any) => req.user?.id || ipKeyGenerator(req.ip || "127.0.0.1"),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "OpenAI rate limit exceeded. Try again in an hour." },
});

app.use(express.json({ limit: "100kb" }));

// Public health probe endpoint for Docker / Azure Container Apps Liveness & Readiness checks
app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "aura-backend",
    timestamp: new Date().toISOString(),
  });
});

// Readiness probe that proves DB credentials work; used by the CD smoke test so a bad DATABASE_URL fails the deploy.
app.get("/health/ready", async (_req, res) => {
  try {
    const { prisma } = await import("./config/prisma");
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ready", database: "ok" });
  } catch {
    res.status(503).json({ status: "unavailable", database: "error" });
  }
});

// Routes below require a valid Supabase JWT verified server-side
app.use(requireAuth);
app.use("/api/profile", profileRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/quiz-attempts", quizAttemptRoutes);
app.use("/api/modules", modulesRoutes);
app.use("/api/simulations", simulationRoutes);
app.use("/api/simulations/attempt", simulationAttemptRoutes);
app.use("/api/regulations", regulationRoutes);
app.use("/api/openai", openaiLimiter, openaiRoutes);
app.use("/api/superadmin", superadminRoutes);

// Error handling middleware (must be last)
app.use(errorHandler);

export default app;
