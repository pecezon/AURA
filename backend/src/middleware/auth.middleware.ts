import { ensureProfile } from "../services/profile.service";
import { supabase } from "../config/supabase";
import { Response, NextFunction } from "express";

export async function requireAuth(req: any, res: any, next: any) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader.split(" ")[1];

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const profile = await ensureProfile(data.user);

  req.user = data.user;
  req.profile = profile;

  next();
}

export function requireCompleteProfile(req: any, res: any, next: any) {
  if (!req.profile.isProfileComplete) {
    return res.status(403).json({ needsCompletion: true });
  }
  next();
}

export function requireAdmin(req: any, res: any, next: any) {
  if (req.profile?.role !== "ADMIN" && req.profile?.role !== "SUPERVISOR") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
}

/**
 * Middleware: verifica que el usuario autenticado sea el dueño del recurso
 * (comparando req.params[paramName] con req.user.id) o que sea ADMIN/SUPERVISOR.
 */
export function requireSelfOrAdmin(paramName = "profileId") {
  return (req: any, res: Response, next: NextFunction) => {
    const targetId = req.params[paramName];
    const isOwner = req.user?.id === targetId;
    const isPrivileged =
      req.profile?.role === "ADMIN" || req.profile?.role === "SUPERVISOR";

    if (!isOwner && !isPrivileged) {
      return res.status(403).json({ error: "Forbidden: you can only access your own data" });
    }
    next();
  };
}
