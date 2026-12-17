import { Router } from "express";
import {
  cancelAppointment,
  cancelMyAppointment,
  confirmAppointmentPayment,
  createAppointment,
  getAppointments,
  getAppointmentsByDoctor,
  getMyAppointments,
  rescheduleMyAppointment,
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
router.post("/me/:id/cancel", bookingRateLimit, requireClerkAuth, cancelMyAppointment);
router.patch("/me/:id/reschedule", bookingRateLimit, requireClerkAuth, rescheduleMyAppointment);
router.post("/", bookingRateLimit, requireClerkAuth, createAppointment);
router.post("/confirm-payment", paymentVerifyRateLimit, requireClerkAuth, confirmAppointmentPayment);
router.get("/doctor/:doctorId", requireDoctorAuth, getAppointmentsByDoctor);
router.get("/", requireAdminAuth, getAppointments);
router.put("/:id", requireAdminOrDoctorAuth, updateAppointment);
router.patch("/:id", requireAdminOrDoctorAuth, updateAppointment);
router.post("/:id/cancel", requireAdminAuth, cancelAppointment);

export default router;
