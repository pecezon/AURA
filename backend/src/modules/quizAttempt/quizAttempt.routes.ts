import { Router } from "express";
import { requireAdmin, requireSelfOrAdmin, requireSelfOrAdminQuery } from "../../middleware/auth.middleware";
import { createQuizAttemptController, getAllAttemptsOfQuizByUserController, getAttemptsByProfileController, getAttemptsByQuizIdController } from "./quizAttempt.controller";

const router = Router();

router.post("/create-quiz-attempt", createQuizAttemptController);
router.get("/get-by-quiz-and-profile", requireSelfOrAdminQuery("profileId"), getAllAttemptsOfQuizByUserController);
// Ownership check: only the owner or ADMIN/SUPERVISOR can inspect attempts by profile
router.get("/by-profile/:profileId", requireSelfOrAdmin("profileId"), getAttemptsByProfileController);
// Only ADMIN/SUPERVISOR can view all worker attempts for a quiz
router.get("/by-quiz/:quizId", requireAdmin, getAttemptsByQuizIdController);

export default router;