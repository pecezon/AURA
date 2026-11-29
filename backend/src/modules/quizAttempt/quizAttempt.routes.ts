import { Router } from "express";
import { requireSelfOrAdmin } from "../../middleware/auth.middleware";
import { createQuizAttemptController, getAllAttemptsOfQuizByUserController, getAttemptsByProfileController, getAttemptsByQuizIdController } from "./quizAttempt.controller";

const router = Router();

router.post("/create-quiz-attempt", createQuizAttemptController);
router.get("/get-by-quiz-and-profile", getAllAttemptsOfQuizByUserController);
// Verificar ownership: solo el dueño o admin pueden ver intentos por perfil
router.get("/by-profile/:profileId", requireSelfOrAdmin("profileId"), getAttemptsByProfileController);
router.get("/by-quiz/:quizId", getAttemptsByQuizIdController);

export default router;