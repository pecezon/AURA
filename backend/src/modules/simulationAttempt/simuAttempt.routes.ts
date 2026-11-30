import { Router } from "express";
import { requireSelfOrAdmin } from "../../middleware/auth.middleware";
import { createNewAttempt, getAllAttemptsByProfile, saveProgress, submitAttempt } from "./simuAttempt.controller";

const router = Router()

// Ownership check: only the owner or ADMIN/SUPERVISOR can list simulation attempts by profile
router.get("/:profileId", requireSelfOrAdmin("profileId"), getAllAttemptsByProfile)
router.post("/create-attempt", createNewAttempt)
router.patch("/save-progress/:attemptId", saveProgress)
router.patch("/submit/:attemptId", submitAttempt)

export default router