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
import {
  bookingRateLimit,
  paymentVerifyRateLimit,
} from "../middleware/rateLimit.js";

const router = Router();

router.get("/me", requireClerkAuth, getMyAppointments);
router.post("/", bookingRateLimit, requireClerkAuth, createAppointment);
router.post("/confirm-payment", paymentVerifyRateLimit, requireClerkAuth, confirmAppointmentPayment);
router.get("/doctor/:doctorId", requireDoctorAuth, getAppointmentsByDoctor);
router.get("/", requireAdminAuth, getAppointments);
router.put("/:id", requireAdminOrDoctorAuth, updateAppointment);
router.patch("/:id", requireAdminOrDoctorAuth, updateAppointment);
router.post("/:id/cancel", requireAdminAuth, cancelAppointment);

export default router;
