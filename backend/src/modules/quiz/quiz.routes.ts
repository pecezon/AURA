import { Router } from "express";
import { requireAdmin } from "../../middleware/auth.middleware";
import { createQuizController} from "./quiz.controller";
import { getQuizByIdController } from "./quiz.controller";
import { getAllQuizzesInAModuleController } from "./quiz.controller";
import { getQuizByNameController } from "./quiz.controller";
import { getAllQuizzesController } from "./quiz.controller";


const router = Router();

// Only ADMIN and SUPERVISOR can create quizzes
router.post("/create-quiz", requireAdmin, createQuizController);
router.get("/search-quiz-by-name", getQuizByNameController);
router.get("/get-quizzes-in-module/:moduleId", getAllQuizzesInAModuleController);
router.get("/", getAllQuizzesController);
router.get("/:id", getQuizByIdController);

export default router;