import { Router } from "express";
import { requireAdmin } from "../../middleware/auth.middleware";
import { createCourseController, getAllCoursesController, searchCoursesByNameController, getCourseByIdController } from "./course.controller";

const router = Router();

router.get("/get-all-courses", getAllCoursesController);
router.get("/search", searchCoursesByNameController);
router.get("/:id", getCourseByIdController);

// Only ADMIN and SUPERVISOR can create courses
router.post("/create-course", requireAdmin, createCourseController);

export default router;
