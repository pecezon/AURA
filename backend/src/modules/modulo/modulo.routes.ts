import { Router } from "express";
import multer from "multer";
import { requireAdmin } from "../../middleware/auth.middleware";
import { createFullModule, getAllModulesByCourseId, getAllModulesContentByTypeAndCourseId, getModuleByTitle, getModuleById, uploadModuleAssetController } from "./modulo.controller";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

// Only ADMIN and SUPERVISOR can create modules or upload module assets to Azure Blob Storage
router.post("/upload", requireAdmin, upload.single("file"), uploadModuleAssetController)
router.post("/create-module", requireAdmin, createFullModule)
router.get("/get-all-modules-by-course/:courseId", getAllModulesByCourseId)
router.get("/get-all-modules-content-by-type", getAllModulesContentByTypeAndCourseId)
router.get("/get-module-by-title", getModuleByTitle)
router.get("/get-module-by-id/:moduleId", getModuleById)

export default router