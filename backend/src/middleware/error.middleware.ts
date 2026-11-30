import express from "express";
import { ZodError } from "zod";

// Global structured error handler (redacts PII/tokens and hides internal stack traces on 5xx)
export const errorHandler = (
  err: any,
  req: express.Request,
  res: express.Response,
  _next: express.NextFunction
) => {
  // Handle Zod validation errors explicitly as 400 with field-level details
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path,
      message: issue.message,
    }));
    return res.status(400).json({
      error: "Validation error",
      details,
    });
  }

  const statusCode =
    Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode <= 599
      ? err.statusCode
      : 500;

  // Structured log without raw request body, headers, or PII
  console.error(
    JSON.stringify({
      level: statusCode >= 500 ? "error" : "warn",
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.path,
      statusCode,
      errorName: err?.name || "Error",
      message: err?.message || "Unexpected error",
    })
  );

  const message =
    statusCode >= 500
      ? "Internal server error"
      : err?.message || "An error occurred";

  res.status(statusCode).json({ error: message });
};