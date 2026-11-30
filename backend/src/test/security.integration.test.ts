import request from "supertest";

// Mock Supabase auth before importing app
const mockGetUser = jest.fn();
jest.mock("../config/supabase", () => ({
  supabase: {
    auth: {
      getUser: (...args: any[]) => mockGetUser(...args),
    },
  },
}));

// Mock Prisma client before importing app
const mockPrisma: any = {
  profile: {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
  },
  course: {
    findMany: jest.fn(),
  },
  courseEnrollment: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  simulationAttempt: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  simulation: {
    findUnique: jest.fn(),
  },
  quizAttempt: {
    findMany: jest.fn(),
  },
};

jest.mock("../config/prisma", () => ({
  prisma: mockPrisma,
}));

// Mock OpenAI service so submitAttempt tests never call external API
jest.mock("../services/openai.service", () => ({
  OpenAIService: jest.fn().mockImplementation(() => ({
    analyzeBehavior: jest.fn().mockResolvedValue("Feedback de prueba"),
  })),
}));

import app from "../app";
import { isEmailDomainAllowed } from "../middleware/auth.middleware";

const EMPLOYEE_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN_ID = "33333333-3333-4333-8333-333333333333";
const ATTEMPT_ID = "44444444-4444-4444-8444-444444444444";
const SIM_ID = "55555555-5555-4555-8555-555555555555";

function mockAuthenticatedUser(id: string, email: string, role: "EMPLOYEE" | "SUPERVISOR" | "ADMIN") {
  mockGetUser.mockResolvedValue({
    data: { user: { id, email } },
    error: null,
  });
  mockPrisma.profile.findUnique.mockResolvedValue({
    id,
    email,
    firstName: "Test",
    lastName: "User",
    employeeId: "EMP-001",
    area: "Operaciones",
    role,
    isProfileComplete: true,
    birthDate: null,
    createdAt: new Date("2026-10-01T00:00:00Z"),
  });
}

describe("Security Controls Integration Suite (Avance 3)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.ALLOWED_EMAIL_DOMAINS;
  });

  describe("1. Security Headers (Helmet) & Health Probe", () => {
    it("GET /health returns 200 without auth, applies Helmet headers, and hides X-Powered-By", async () => {
      const res = await request(app).get("/health");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["x-powered-by"]).toBeUndefined();
    });
  });

  describe("2. Restricted CORS Policy (N2)", () => {
    it("allows requests from trusted localhost origin", async () => {
      const res = await request(app)
        .get("/health")
        .set("Origin", "http://localhost:5173");
      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    });

    it("rejects requests from untrusted external origins with 403", async () => {
      const res = await request(app)
        .get("/health")
        .set("Origin", "https://evil-attacker.example.com");
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/CORS/i);
    });
  });

  describe("3. Authentication & Rate Limit Headers (requireAuth + C3)", () => {
    it("rejects unauthenticated API requests with 401 and includes RateLimit headers", async () => {
      const res = await request(app).get("/api/courses/get-all-courses");
      expect(res.status).toBe(401);
      expect(res.headers["ratelimit-limit"]).toBeDefined();
    });

    it("enforces optional ALLOWED_EMAIL_DOMAINS when configured", () => {
      expect(isEmailDomainAllowed("anyone@gmail.com")).toBe(true);
      process.env.ALLOWED_EMAIL_DOMAINS = "sempra.com,cetys.edu.mx";
      expect(isEmailDomainAllowed("worker@sempra.com")).toBe(true);
      expect(isEmailDomainAllowed("student@cetys.edu.mx")).toBe(true);
      expect(isEmailDomainAllowed("intruder@evil.com")).toBe(false);
    });
  });

  describe("4. Server-Side RBAC (C4 — Blocking EMPLOYEE on Admin/Supervisor Routes)", () => {
    beforeEach(() => {
      mockAuthenticatedUser(EMPLOYEE_ID, "worker@sempra.com", "EMPLOYEE");
    });

    it("blocks EMPLOYEE from POST /api/courses/create-course (403)", async () => {
      const res = await request(app)
        .post("/api/courses/create-course")
        .set("Authorization", "Bearer valid-employee-token")
        .send({ title: "Fake Course" });
      expect(res.status).toBe(403);
    });

    it("blocks EMPLOYEE from POST /api/modules/create-module (403)", async () => {
      const res = await request(app)
        .post("/api/modules/create-module")
        .set("Authorization", "Bearer valid-employee-token")
        .send({ title: "Fake Module" });
      expect(res.status).toBe(403);
    });

    it("blocks EMPLOYEE from POST /api/quizzes/create-quiz (403)", async () => {
      const res = await request(app)
        .post("/api/quizzes/create-quiz")
        .set("Authorization", "Bearer valid-employee-token")
        .send({ title: "Fake Quiz" });
      expect(res.status).toBe(403);
    });

    it("blocks EMPLOYEE from POST /api/simulations/simulation-create (403)", async () => {
      const res = await request(app)
        .post("/api/simulations/simulation-create")
        .set("Authorization", "Bearer valid-employee-token")
        .send({ title: "Fake Sim" });
      expect(res.status).toBe(403);
    });

    it("blocks EMPLOYEE from GET /api/profile/all (403 — mitigates PII exposure)", async () => {
      const res = await request(app)
        .get("/api/profile/all")
        .set("Authorization", "Bearer valid-employee-token");
      expect(res.status).toBe(403);
    });

    it("blocks EMPLOYEE from GET /api/enrollments/all and POST /api/enrollments/course-enrollment (403)", async () => {
      const resAll = await request(app)
        .get("/api/enrollments/all")
        .set("Authorization", "Bearer valid-employee-token");
      expect(resAll.status).toBe(403);

      const resCreate = await request(app)
        .post("/api/enrollments/course-enrollment")
        .set("Authorization", "Bearer valid-employee-token")
        .send({ profileId: OTHER_USER_ID, courseId: SIM_ID });
      expect(resCreate.status).toBe(403);
    });
  });

  describe("5. IDOR Protection (requireSelfOrAdmin)", () => {
    it("blocks EMPLOYEE from reading another user's profile, enrollments, and attempts (403)", async () => {
      mockAuthenticatedUser(EMPLOYEE_ID, "worker@sempra.com", "EMPLOYEE");

      const resProfile = await request(app)
        .get(`/api/profile/${OTHER_USER_ID}`)
        .set("Authorization", "Bearer valid-employee-token");
      expect(resProfile.status).toBe(403);

      const resEnroll = await request(app)
        .get(`/api/enrollments/${OTHER_USER_ID}`)
        .set("Authorization", "Bearer valid-employee-token");
      expect(resEnroll.status).toBe(403);

      const resSim = await request(app)
        .get(`/api/simulations/attempt/${OTHER_USER_ID}`)
        .set("Authorization", "Bearer valid-employee-token");
      expect(resSim.status).toBe(403);

      const resQuiz = await request(app)
        .get(`/api/quiz-attempts/by-profile/${OTHER_USER_ID}`)
        .set("Authorization", "Bearer valid-employee-token");
      expect(resQuiz.status).toBe(403);
    });

    it("allows EMPLOYEE to read their own simulation attempts (200)", async () => {
      mockAuthenticatedUser(EMPLOYEE_ID, "worker@sempra.com", "EMPLOYEE");
      mockPrisma.simulationAttempt.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get(`/api/simulations/attempt/${EMPLOYEE_ID}`)
        .set("Authorization", "Bearer valid-employee-token");
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("allows ADMIN to read another user's simulation attempts (200)", async () => {
      mockAuthenticatedUser(ADMIN_ID, "admin@sempra.com", "ADMIN");
      mockPrisma.simulationAttempt.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get(`/api/simulations/attempt/${OTHER_USER_ID}`)
        .set("Authorization", "Bearer valid-admin-token");
      expect(res.status).toBe(200);
    });
  });

  describe("6. Evaluation Integrity (R1, R2, R3, R4 — Simulation Attempts)", () => {
    it("R3: blocks EMPLOYEE from submitting another user's simulation attempt (403)", async () => {
      mockAuthenticatedUser(EMPLOYEE_ID, "worker@sempra.com", "EMPLOYEE");
      mockPrisma.simulationAttempt.findUnique.mockResolvedValue({
        id: ATTEMPT_ID,
        simulationId: SIM_ID,
        profileId: OTHER_USER_ID,
        score: 0,
        passed: false,
        events: [],
        riskScore: 0,
        createdAt: new Date(Date.now() - 30_000),
      });

      const res = await request(app)
        .patch(`/api/simulations/attempt/submit/${ATTEMPT_ID}`)
        .set("Authorization", "Bearer valid-employee-token")
        .send({ events: [], timeTakenSeconds: 10 });
      expect(res.status).toBe(403);
    });

    it("R2: rejects duplicate submission of an already-submitted attempt with 409 Conflict", async () => {
      mockAuthenticatedUser(EMPLOYEE_ID, "worker@sempra.com", "EMPLOYEE");
      mockPrisma.simulationAttempt.findUnique.mockResolvedValue({
        id: ATTEMPT_ID,
        simulationId: SIM_ID,
        profileId: EMPLOYEE_ID,
        score: 90,
        passed: true,
        events: [{ type: "SUBMIT", timestamp: Date.now(), timeTakenSeconds: 45 }],
        riskScore: 90,
        createdAt: new Date(Date.now() - 60_000),
      });

      const res = await request(app)
        .patch(`/api/simulations/attempt/submit/${ATTEMPT_ID}`)
        .set("Authorization", "Bearer valid-employee-token")
        .send({ events: [], timeTakenSeconds: 10 });
      expect(res.status).toBe(409);
    });

    it("R1: ignores client-spoofed score=100 when events are empty and computes score server-side", async () => {
      mockAuthenticatedUser(EMPLOYEE_ID, "worker@sempra.com", "EMPLOYEE");
      mockPrisma.simulationAttempt.findUnique.mockResolvedValue({
        id: ATTEMPT_ID,
        simulationId: SIM_ID,
        profileId: EMPLOYEE_ID,
        score: 0,
        passed: false,
        events: [],
        riskScore: 0,
        createdAt: new Date(Date.now() - 30_000),
      });
      mockPrisma.simulation.findUnique.mockResolvedValue({
        id: SIM_ID,
        passingScore: 70,
        configuration: {
          timeLimitSeconds: 120,
          hotspots: [{ id: "h1", x: 50, y: 50, radius: 10, label: "Valve" }],
        },
      });
      mockPrisma.simulationAttempt.update.mockImplementation(async ({ data }: any) => ({
        id: ATTEMPT_ID,
        simulationId: SIM_ID,
        profileId: EMPLOYEE_ID,
        score: data.score,
        passed: data.passed,
        riskScore: data.riskScore,
        events: data.events,
        createdAt: new Date(Date.now() - 30_000),
      }));

      const res = await request(app)
        .patch(`/api/simulations/attempt/submit/${ATTEMPT_ID}`)
        .set("Authorization", "Bearer valid-employee-token")
        .send({ score: 100, events: [], timeTakenSeconds: 5 });

      expect(res.status).toBe(200);
      expect(res.body.score).toBe(0);
      expect(res.body.passed).toBe(false);
    });
  });
});
