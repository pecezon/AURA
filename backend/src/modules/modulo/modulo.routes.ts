import { Router } from "express";
import { requireAdmin } from "../../middleware/auth.middleware";
import { createFullModule, getAllModulesByCourseId, getAllModulesContentByTypeAndCourseId, getModuleByTitle, getModuleById } from "./modulo.controller";

const router = Router();

// Only ADMIN and SUPERVISOR can create modules
router.post("/create-module", requireAdmin, createFullModule)
router.get("/get-all-modules-by-course/:courseId", getAllModulesByCourseId)
router.get("/get-all-modules-content-by-type", getAllModulesContentByTypeAndCourseId)
router.get("/get-module-by-title", getModuleByTitle)
router.get("/get-module-by-id/:moduleId", getModuleById)

export default router