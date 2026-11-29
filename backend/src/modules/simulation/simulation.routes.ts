import { Router } from "express";
import { requireAdmin } from "../../middleware/auth.middleware";
import { createNewSimulation, getSimulationById, getSimulationByModuleId, getSimulationByTitle, updateSimulation } from "./simulation.controller";


const router = Router()

router.get("/simulation-by-module/:moduleId", getSimulationByModuleId)
router.get("/simulation-by-title", getSimulationByTitle)
router.get("/:simulationId", getSimulationById)
// Solo ADMIN y SUPERVISOR pueden crear/modificar simulaciones
router.post("/simulation-create", requireAdmin, createNewSimulation)
router.put("/update-simulation/:simulationId", requireAdmin, updateSimulation)

export default router
