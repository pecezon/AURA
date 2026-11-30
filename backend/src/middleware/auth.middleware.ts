import { NextFunction, Response } from "express";
import { ensureProfile } from "../services/profile.service";
import { supabase } from "../config/supabase";

/**
 * Optional email domain allowlist (e.g. ALLOWED_EMAIL_DOMAINS="sempra.com,cetys.edu.mx").
 * When unset or empty, any authenticated Google account is permitted (demo mode).
 */
export function isEmailDomainAllowed(email?: string | null): boolean {
  const raw = (process.env.ALLOWED_EMAIL_DOMAINS || "").trim();
  if (!raw) return true;
  if (!email) return false;

  const allowedDomains = raw
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);

  if (allowedDomains.length === 0) return true;

  const domain = email.trim().toLowerCase().split("@")[1];
  return Boolean(domain && allowedDomains.includes(domain));
}

export async function requireAuth(req: any, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader.split(" ")[1];

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  if (!isEmailDomainAllowed(data.user.email)) {
    console.warn(
      JSON.stringify({
        event: "SECURITY_BLOCK_UNAUTHORIZED_DOMAIN",
        timestamp: new Date().toISOString(),
        userId: data.user.id,
        path: req.path,
      })
    );
    return res.status(403).json({
      message: "Forbidden: email domain is not authorized for this organization",
    });
  }

  const profile = await ensureProfile(data.user);

  req.user = data.user;
  req.profile = profile;

  next();
}

export function requireCompleteProfile(req: any, res: Response, next: NextFunction) {
  if (!req.profile.isProfileComplete) {
    return res.status(403).json({ needsCompletion: true });
  }
  next();
}

export function requireAdmin(req: any, res: Response, next: NextFunction) {
  if (req.profile?.role !== "ADMIN" && req.profile?.role !== "SUPERVISOR") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
}

/**
 * Checks resource ownership against a route param (default "profileId").
 * Allows access only if the caller owns the target resource or holds ADMIN/SUPERVISOR role.
 */
export function requireSelfOrAdmin(paramName = "profileId") {
  return (req: any, res: Response, next: NextFunction) => {
    const targetId = req.params[paramName];
    const isOwner = req.user?.id === targetId;
    const isPrivileged =
      req.profile?.role === "ADMIN" || req.profile?.role === "SUPERVISOR";

    if (!isOwner && !isPrivileged) {
      return res
        .status(403)
        .json({ error: "Forbidden: you can only access your own data" });
    }
    next();
  };
}

/**
 * Checks resource ownership against a query param (default "profileId").
 * Allows access only if the caller owns the target resource or holds ADMIN/SUPERVISOR role.
 */
export function requireSelfOrAdminQuery(queryName = "profileId") {
  return (req: any, res: Response, next: NextFunction) => {
    const targetId = req.query?.[queryName];
    const isOwner = typeof targetId === "string" && req.user?.id === targetId;
    const isPrivileged =
      req.profile?.role === "ADMIN" || req.profile?.role === "SUPERVISOR";

    if (!isOwner && !isPrivileged) {
      return res
        .status(403)
        .json({ error: "Forbidden: you can only access your own data" });
    }
    next();
  };
}
