import { Router } from "express";
import {
  cancelMyServiceAppointment,
  cancelServiceAppointment,
  confirmServicePayment,
  createServiceAppointment,
  getMyServiceAppointments,
  getServiceAppointmentStats,
  getServiceAppointments,
  rescheduleMyServiceAppointment,
  updateServiceAppointment,
} from "../controllers/serviceAppointmentController.js";
import { requireAdminAuth } from "../middleware/adminAuth.js";
import { requireClerkAuth } from "../middleware/auth.js";
import {
  bookingRateLimit,
  paymentVerifyRateLimit,
} from "../middleware/rateLimit.js";

const router = Router();

router.get("/me", requireClerkAuth, getMyServiceAppointments);
router.post("/me/:id/cancel", bookingRateLimit, requireClerkAuth, cancelMyServiceAppointment);
router.patch("/me/:id/reschedule", bookingRateLimit, requireClerkAuth, rescheduleMyServiceAppointment);
router.post("/", bookingRateLimit, requireClerkAuth, createServiceAppointment);
router.post("/confirm-payment", paymentVerifyRateLimit, requireClerkAuth, confirmServicePayment);
router.get("/stats/summary", requireAdminAuth, getServiceAppointmentStats);
router.get("/", requireAdminAuth, getServiceAppointments);
router.put("/:id", requireAdminAuth, updateServiceAppointment);
router.patch("/:id", requireAdminAuth, updateServiceAppointment);
router.post("/:id/cancel", requireAdminAuth, cancelServiceAppointment);

export default router;
