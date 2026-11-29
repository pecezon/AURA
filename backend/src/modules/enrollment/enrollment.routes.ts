import { Router } from "express";
import { requireAdmin, requireSelfOrAdmin } from "../../middleware/auth.middleware";
import { enrollInCourseController, getAllEnrollmentsController, getEnrollmentsByProfileIdController, getEnrollmentController, completeModuleController } from "./enrollment.controller";

const router = Router();

router.post("/course-enrollment", enrollInCourseController);
// Solo ADMIN/SUPERVISOR pueden ver todos los enrollments
router.get("/all", requireAdmin, getAllEnrollmentsController);
// Verificar ownership: solo el dueño o admin pueden ver enrollments por profileId
router.get("/:profileId", requireSelfOrAdmin("profileId"), getEnrollmentsByProfileIdController);
router.get("/:profileId/:courseId", requireSelfOrAdmin("profileId"), getEnrollmentController);
router.patch("/:profileId/:courseId/complete-module", completeModuleController);

export default router;