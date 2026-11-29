import { Router } from "express";
import { createCourseController, getAllCoursesController, searchCoursesByNameController, getCourseByIdController } from "./course.controller";
import { requireAdmin } from "../../middleware/auth.middleware";

const router = Router();

router.get("/get-all-courses", getAllCoursesController);
router.get("/search", searchCoursesByNameController);
router.get("/:id", getCourseByIdController);

// Solo ADMIN y SUPERVISOR pueden crear cursos
router.post("/create-course", requireAdmin, createCourseController);

export default router;
