import { Router } from "express";
import {
  createService,
  deleteService,
  getService,
  getServices,
  updateService,
} from "../controllers/serviceController.js";
import { requireAdminAuth } from "../middleware/adminAuth.js";
import { upload } from "../middleware/upload.js";

const router = Router();

router.get("/", getServices);
router.post("/", requireAdminAuth, upload.single("image"), createService);
router.get("/:id", getService);
router.put("/:id", requireAdminAuth, upload.single("image"), updateService);
router.patch("/:id", requireAdminAuth, upload.single("image"), updateService);
router.delete("/:id", requireAdminAuth, deleteService);

export default router;
