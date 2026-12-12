import { Router } from "express";
import {
  createDoctor,
  deleteDoctor,
  getDoctor,
  getDoctors,
  loginDoctor,
  updateDoctor,
} from "../controllers/doctorController.js";
import {
  requireAdminAuth,
  requireAdminOrDoctorOwner,
} from "../middleware/adminAuth.js";
import { upload } from "../middleware/upload.js";

const router = Router();

router.post("/login", loginDoctor);
router.get("/", getDoctors);
router.post("/", requireAdminAuth, upload.single("image"), createDoctor);
router.get("/:id", getDoctor);
router.put("/:id", requireAdminOrDoctorOwner, upload.single("image"), updateDoctor);
router.patch("/:id", requireAdminOrDoctorOwner, upload.single("image"), updateDoctor);
router.delete("/:id", requireAdminAuth, deleteDoctor);

export default router;
