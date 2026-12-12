import { Router } from "express";
import {
  cancelAppointment,
  confirmAppointmentPayment,
  createAppointment,
  getAppointments,
  getAppointmentsByDoctor,
  getMyAppointments,
  updateAppointment,
} from "../controllers/appointmentController.js";
import {
  requireClerkAuth,
  requireDoctorAuth,
} from "../middleware/auth.js";
import {
  requireAdminAuth,
  requireAdminOrDoctorAuth,
} from "../middleware/adminAuth.js";

const router = Router();

router.get("/me", requireClerkAuth, getMyAppointments);
router.post("/", requireClerkAuth, createAppointment);
router.post("/confirm-payment", requireClerkAuth, confirmAppointmentPayment);
router.get("/doctor/:doctorId", requireDoctorAuth, getAppointmentsByDoctor);
router.get("/", requireAdminAuth, getAppointments);
router.put("/:id", requireAdminOrDoctorAuth, updateAppointment);
router.patch("/:id", requireAdminOrDoctorAuth, updateAppointment);
router.post("/:id/cancel", requireAdminAuth, cancelAppointment);

export default router;
