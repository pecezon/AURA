import { Router } from "express";
import { requireAdmin, requireCompleteProfile, requireSelfOrAdmin } from "../../middleware/auth.middleware";
import { prisma } from "../../config/prisma";
import { updateProfileController, searchProfilesController, getProfileByIdController, getMyProfile, getAllProfilesController } from "./profile.controller";

const router = Router();

// Get current user's profile
router.get("/", getMyProfile);

router.get(
  "/dashboard-data/:id",
  requireCompleteProfile,
  (req, _, next) => {
     // Ensure users can only access their own dashboard data
     req.params.id = (req as any).user.id;
     next();
   },
  getProfileByIdController
);

// Only ADMIN/SUPERVISOR can list or search all worker profiles (mitigates E4 PII exposure)
router.get("/all", requireAdmin, getAllProfilesController);
router.put("/update", updateProfileController);
router.get("/search", requireAdmin, searchProfilesController);
// Ownership check: only the owner or ADMIN/SUPERVISOR can inspect a profile by ID
router.get("/:id", requireSelfOrAdmin("id"), getProfileByIdController);

router.post("/complete-profile", async (req, res) => {
  const { firstName, lastName, birthDate, employeeId, area } = req.body;

  const parsedBirthDate = new Date(birthDate);
  if (!birthDate || isNaN(parsedBirthDate.getTime())) {
    return res
      .status(400)
      .json({ message: "Invalid birthDate. Please provide a valid date." });
  }

  const updated = await prisma.profile.update({
    where: { id: (req as any).user.id },
    data: {
      firstName,
      lastName,
      birthDate: parsedBirthDate,
      employeeId,
      area,
      isProfileComplete: true,
    },
  });

  res.json(updated);
});


export default router;
