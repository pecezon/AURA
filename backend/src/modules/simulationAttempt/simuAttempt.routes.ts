import { Router } from "express";
import { requireSelfOrAdmin } from "../../middleware/auth.middleware";
import { createNewAttempt, getAllAttemptsByProfile, saveProgress, submitAttempt } from "./simuAttempt.controller";

const router = Router()

// Verificar ownership: solo el dueño o admin pueden ver intentos de simulación
router.get("/:profileId", requireSelfOrAdmin("profileId"), getAllAttemptsByProfile)
router.post("/create-attempt", createNewAttempt)
router.patch("/save-progress/:attemptId", saveProgress) 
router.patch("/submit/:attemptId", submitAttempt)

export default router