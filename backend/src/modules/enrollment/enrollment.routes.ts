import { Router } from "express";
import { requireAdmin, requireSelfOrAdmin } from "../../middleware/auth.middleware";
import { enrollInCourseController, getAllEnrollmentsController, getEnrollmentsByProfileIdController, getEnrollmentController, completeModuleController } from "./enrollment.controller";

const router = Router();

// Only ADMIN/SUPERVISOR can assign courses to workers (R8)
router.post("/course-enrollment", requireAdmin, enrollInCourseController);
// Only ADMIN/SUPERVISOR can list all enrollments
router.get("/all", requireAdmin, getAllEnrollmentsController);
// Ownership check: only the owner or ADMIN/SUPERVISOR can read enrollments by profileId
router.get("/:profileId", requireSelfOrAdmin("profileId"), getEnrollmentsByProfileIdController);
router.get("/:profileId/:courseId", requireSelfOrAdmin("profileId"), getEnrollmentController);
router.patch("/:profileId/:courseId/complete-module", completeModuleController);

export default router;