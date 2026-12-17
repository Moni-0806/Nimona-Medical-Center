import mongoose from "mongoose";
import Appointment from "../models/Appointment.js";
import Doctor from "../models/Doctor.js";
import { stripe } from "../config/stripe.js";
import {
  ChapaApiError,
  generateTxRef,
  getBackendBase,
  getCheckoutExpiryMinutes,
  getFrontendBase,
  getPaymentCurrency,
  initializeTransaction,
  isChapaConfigured,
  normalizeEthiopianPhone,
  sanitizeCustomization,
  sanitizeEmail,
  splitPatientName,
} from "../config/chapa.js";
import {
  confirmChapaRecordPayment,
  expirePendingSlotBookings,
} from "./paymentController.js";
import { notifyMany } from "./notificationController.js";
import {
  escapeRegex,
  isValidId,
  pagination,
} from "./helpers.js";

const appointmentStatuses = ["Pending", "Confirmed", "Completed", "Canceled", "Rescheduled"];
const isDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date || ""));

function paymentError(res, message = "Chapa online payment is not configured on the server") {
  return res.status(503).json({
    success: false,
    message,
  });
}

export async function createAppointment(req, res, next) {
  let appointment;
  try {
    const body = req.body || {};
    const doctorId = body.doctorId;
    if (!isValidId(doctorId)) {
      return res.status(400).json({ success: false, message: "A valid doctorId is required" });
    }
    if (!String(body.patientName || "").trim() || !String(body.mobile || "").trim()) {
      return res.status(400).json({ success: false, message: "patientName and mobile are required" });
    }
    if (!isDate(body.date) || !String(body.time || "").trim()) {
      return res.status(400).json({ success: false, message: "A valid date (YYYY-MM-DD) and time are required" });
    }

    const doctor = await Doctor.findById(doctorId);
    if (!doctor) return res.status(404).json({ success: false, message: "Doctor not found" });
    if (doctor.availability === "Unavailable") {
      return res.status(409).json({ success: false, message: "Doctor is currently unavailable" });
    }
    await expirePendingSlotBookings(
      Appointment,
      { doctorId, date: body.date, time: String(body.time) },
      { isService: false },
    );

    const existingBooking = await Appointment.exists({
      doctorId,
      date: body.date,
      time: String(body.time),
      status: { $ne: "Canceled" },
    });
    if (existingBooking) {
      return res.status(409).json({ success: false, message: "This appointment slot is already booked" });
    }

    const fee = Number(doctor.fee || 0);
    const method = String(body.paymentMethod || "Cash").toLowerCase() === "cash" ? "Cash" : "Online";
    const isFree = fee === 0;
    const currency = getPaymentCurrency();
    const appointmentId = new mongoose.Types.ObjectId();
    const txRef = !isFree && method === "Online" ? generateTxRef("nmc-doc", appointmentId) : null;
    const expiresAt =
      !isFree && method === "Online"
        ? new Date(Date.now() + getCheckoutExpiryMinutes() * 60 * 1000)
        : null;

    if (!isFree && method === "Online") {
      if (!isChapaConfigured()) {
        return paymentError(res);
      }
      if (!getFrontendBase(req)) {
        return res.status(500).json({
          success: false,
          message: "Frontend URL could not be determined. Set FRONTEND_URL.",
        });
      }
    }

    try {
      appointment = await Appointment.create({
        _id: appointmentId,
        patientName: String(body.patientName).trim(),
        mobile: String(body.mobile).trim(),
        age: body.age === "" || body.age === undefined ? null : Number(body.age),
        gender: body.gender || "",
        email: sanitizeEmail(body.email) || "",
        doctorId: doctor._id,
        doctorName: doctor.name,
        speciality: doctor.specialization || "",
        doctorImage: {
          url: doctor.imageUrl || body.doctorImageUrl || "",
          publicId: doctor.imagePublicId || body.doctorImagePublicId || "",
        },
        date: body.date,
        time: String(body.time),
        fees: fee,
        status: isFree ? "Confirmed" : "Pending",
        payment: {
          method,
          status: isFree ? "Paid" : "Pending",
          amount: fee,
          provider: isFree ? "free" : method === "Cash" ? "cash" : "chapa",
          txRef,
          currency,
          expiresAt,
          meta: {},
        },
        paidAt: isFree ? new Date() : null,
        notes: body.notes || "",
        createdBy: req.clerkUserId,
        owner: doctor.owner || null,
      });
    } catch (createError) {
      if (createError?.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "This appointment slot is already booked",
        });
      }
      throw createError;
    }

    if (isFree || method === "Cash") {
      await notifyMany([
        {
          recipientRole: "patient",
          recipientId: req.clerkUserId,
          type: "success",
          category: "appointment",
          title: "Appointment Booked",
          message: `Your ${isFree ? "complimentary" : "Cash"} appointment with ${doctor.name} is scheduled for ${body.date} at ${body.time}.`,
          link: "/appointments",
          meta: { appointmentId: String(appointment._id || appointmentId) },
        },
        {
          recipientRole: "doctor",
          recipientId: String(doctor._id),
          type: "info",
          category: "appointment",
          title: "New Patient Appointment",
          message: `${String(body.patientName).trim()} booked an appointment for ${body.date} at ${body.time} (${isFree ? "Free" : "Cash"}).`,
          link: `/doctor-admin/${String(doctor._id)}/appointments`,
          meta: { appointmentId: String(appointment._id || appointmentId) },
        },
        {
          recipientRole: "admin",
          recipientId: "admin",
          type: "info",
          category: "appointment",
          title: "New Doctor Booking",
          message: `${String(body.patientName).trim()} booked ${doctor.name} on ${body.date} at ${body.time} (${isFree ? "Free" : "Cash"}).`,
          link: "/appointments",
          meta: { appointmentId: String(appointment._id || appointmentId) },
        },
      ]);
      return res.status(201).json({
        success: true,
        appointment,
        checkoutUrl: null,
      });
    }

    const frontendBase = getFrontendBase(req);
    const backendBase = getBackendBase(req);
    const { firstName, lastName } = splitPatientName(body.patientName);

    try {
      const chapaPayload = {
        amount: String(fee),
        currency,
        email: sanitizeEmail(body.email) || "patient@nimonamedical.com",
        first_name: firstName,
        last_name: lastName,
        phone_number: normalizeEthiopianPhone(body.mobile),
        tx_ref: txRef,
        return_url: `${frontendBase}/appointment/success?tx_ref=${encodeURIComponent(txRef)}`,
        ...(backendBase
          ? { callback_url: `${backendBase}/api/payments/chapa/callback` }
          : {}),
        customization: sanitizeCustomization(
          "Nimona Medical",
          `Appointment with ${doctor.name} on ${body.date}`,
        ),
      };
      const session = await initializeTransaction(chapaPayload);
      const checkoutUrl = session.data.checkout_url;
      if (appointment.payment) appointment.payment.checkoutUrl = checkoutUrl;
      if (typeof appointment.save === "function") await appointment.save();
      await notifyMany([
        {
          recipientRole: "patient",
          recipientId: req.clerkUserId,
          type: "info",
          category: "payment",
          title: "Complete Online Payment",
          message: `Slot held for ${doctor.name} on ${body.date} at ${body.time}. Complete your ETB ${fee} Chapa payment to confirm.`,
          link: "/appointments",
          meta: { appointmentId: String(appointment._id || appointmentId), txRef },
        },
        {
          recipientRole: "admin",
          recipientId: "admin",
          type: "info",
          category: "appointment",
          title: "Pending Online Doctor Booking",
          message: `${String(body.patientName).trim()} initiated an online booking with ${doctor.name} (${body.date} at ${body.time}).`,
          link: "/appointments",
          meta: { appointmentId: String(appointment._id || appointmentId), txRef },
        },
      ]);
      return res.status(201).json({
        success: true,
        appointment,
        txRef,
        checkoutUrl,
      });
    } catch (error) {
      if (typeof appointment?.deleteOne === "function") {
        await appointment.deleteOne();
      }
      appointment = null;
      console.error("Chapa Checkout session creation failed:", error.message);
      const status = error instanceof ChapaApiError ? error.status : 502;
      return res.status(status).json({
        success: false,
        message: "Could not create an online checkout session. Please try again or pay in cash.",
      });
    }
  } catch (error) {
    return next(error);
  }
}

export async function getAppointments(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query, 50, 200);
    const filter = {};
    for (const key of ["doctorId", "mobile", "status"]) {
      if (req.query[key]) filter[key] = req.query[key];
    }
    const ownerFilter = req.query.patientClerkId || req.query.createdBy;
    if (ownerFilter) filter.createdBy = ownerFilter;
    const search = String(req.query.search || "").trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ patientName: regex }, { mobile: regex }, { notes: regex }];
    }
    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .populate("doctorId", "name specialization imageUrl fee")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Appointment.countDocuments(filter),
    ]);
    return res.json({
      success: true,
      appointments,
      data: appointments,
      meta: { page, limit, total },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyAppointments(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query, 100, 200);
    const [appointments, total] = await Promise.all([
      Appointment.find({ createdBy: req.clerkUserId })
        .populate("doctorId", "name specialization imageUrl fee experience")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Appointment.countDocuments({ createdBy: req.clerkUserId }),
    ]);
    return res.json({
      success: true,
      appointments,
      data: appointments,
      meta: { page, limit, total },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAppointmentsByDoctor(req, res, next) {
  try {
    const doctorId = req.params.doctorId;
    if (!isValidId(doctorId)) return res.status(400).json({ success: false, message: "Invalid doctor id" });
    if (String(req.doctorId) !== String(doctorId)) {
      return res.status(403).json({ success: false, message: "Not authorized for this doctor's appointments" });
    }
    const { page, limit, skip } = pagination(req.query, 50, 200);
    const filter = { doctorId };
    for (const key of ["mobile", "status"]) {
      if (req.query[key]) filter[key] = req.query[key];
    }
    const search = String(req.query.search || "").trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ patientName: regex }, { mobile: regex }, { notes: regex }];
    }
    const [appointments, total] = await Promise.all([
      Appointment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Appointment.countDocuments(filter),
    ]);
    return res.json({
      success: true,
      appointments,
      data: appointments,
      meta: { page, limit, total },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid appointment id" });
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ success: false, message: "Appointment not found" });
    if (!req.adminEmail && String(appointment.doctorId) !== String(req.doctorId)) {
      return res.status(403).json({ success: false, message: "Not authorized to update this appointment" });
    }
    const body = req.body || {};
    const terminal = ["Completed", "Canceled"].includes(appointment.status);
    if (terminal && body.status && body.status !== appointment.status) {
      return res.status(400).json({ success: false, message: "Cannot change status of a completed or canceled appointment" });
    }
    if (body.status !== undefined) {
      if (!appointmentStatuses.includes(body.status)) {
        return res.status(400).json({ success: false, message: "Invalid appointment status" });
      }
      appointment.status = body.status;
      if (
        body.status === "Completed" &&
        appointment.payment?.method === "Cash" &&
        appointment.payment?.status === "Pending"
      ) {
        appointment.payment.status = "Paid";
        if (!appointment.paidAt) appointment.paidAt = new Date();
      }
    }
    if (body.notes !== undefined) appointment.notes = String(body.notes);
    if (body.date !== undefined || body.time !== undefined) {
      if (terminal) {
        return res.status(400).json({ success: false, message: "Cannot reschedule a completed or canceled appointment" });
      }
      const date = body.date ?? appointment.date;
      const time = body.time ?? appointment.time;
      if (!isDate(date) || !String(time).trim()) {
        return res.status(400).json({ success: false, message: "A valid date and time are required" });
      }
      appointment.rescheduledTo = { date, time: String(time) };
      appointment.date = date;
      appointment.time = String(time);
      appointment.status = "Rescheduled";
    }
    await appointment.save();

    const statusType =
      appointment.status === "Canceled"
        ? "warning"
        : appointment.status === "Rescheduled"
          ? "info"
          : "success";
    const statusNotifications = [];
    if (appointment.createdBy) {
      statusNotifications.push({
        recipientRole: "patient",
        recipientId: String(appointment.createdBy),
        type: statusType,
        category: "appointment",
        title: `Appointment ${appointment.status}`,
        message: `Your appointment with ${appointment.doctorName || "your doctor"} on ${appointment.date} at ${appointment.time} is now ${appointment.status}.`,
        link: "/appointments",
        meta: { appointmentId: String(appointment._id) },
      });
    }
    if (req.adminEmail && appointment.doctorId) {
      statusNotifications.push({
        recipientRole: "doctor",
        recipientId: String(appointment.doctorId),
        type: statusType,
        category: "appointment",
        title: `Appointment ${appointment.status} by Admin`,
        message: `${appointment.patientName}'s appointment (${appointment.date} at ${appointment.time}) was updated to ${appointment.status}.`,
        link: `/doctor-admin/${String(appointment.doctorId)}/appointments`,
        meta: { appointmentId: String(appointment._id) },
      });
    } else if (!req.adminEmail) {
      statusNotifications.push({
        recipientRole: "admin",
        recipientId: "admin",
        type: statusType,
        category: "appointment",
        title: `Appointment ${appointment.status} by Doctor`,
        message: `${appointment.doctorName || "Doctor"} updated ${appointment.patientName}'s appointment (${appointment.date} at ${appointment.time}) to ${appointment.status}.`,
        link: "/appointments",
        meta: { appointmentId: String(appointment._id) },
      });
    }
    await notifyMany(statusNotifications);

    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

function applyCancelTransition(appointment) {
  if (appointment.status === "Completed") {
    return "Cannot cancel a completed appointment";
  }
  if (appointment.status === "Canceled") {
    return "Appointment is already canceled";
  }
  appointment.status = "Canceled";
  if (appointment.payment?.status !== "Paid") {
    appointment.payment.status = "Canceled";
  }
  return null;
}

export async function cancelAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid appointment id" });
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ success: false, message: "Appointment not found" });
    const errMessage = applyCancelTransition(appointment);
    if (errMessage) {
      return res.status(400).json({ success: false, message: errMessage });
    }
    await appointment.save();
    await notifyMany([
      appointment.createdBy
        ? {
            recipientRole: "patient",
            recipientId: String(appointment.createdBy),
            type: "warning",
            category: "appointment",
            title: "Appointment Canceled",
            message: `Your appointment with ${appointment.doctorName || "your doctor"} on ${appointment.date} at ${appointment.time} was canceled by clinic administration.`,
            link: "/appointments",
            meta: { appointmentId: String(appointment._id) },
          }
        : null,
      appointment.doctorId
        ? {
            recipientRole: "doctor",
            recipientId: String(appointment.doctorId),
            type: "warning",
            category: "appointment",
            title: "Appointment Canceled by Admin",
            message: `${appointment.patientName}'s appointment on ${appointment.date} at ${appointment.time} was canceled.`,
            link: `/doctor-admin/${String(appointment.doctorId)}/appointments`,
            meta: { appointmentId: String(appointment._id) },
          }
        : null,
    ]);
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function cancelMyAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment id" });
    }
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }
    if (String(appointment.createdBy) !== String(req.clerkUserId)) {
      return res.status(403).json({ success: false, message: "Not authorized to cancel this appointment" });
    }
    const errMessage = applyCancelTransition(appointment);
    if (errMessage) {
      return res.status(400).json({ success: false, message: errMessage });
    }
    await appointment.save();
    await notifyMany([
      {
        recipientRole: "patient",
        recipientId: String(req.clerkUserId),
        type: "warning",
        category: "appointment",
        title: "Appointment Canceled",
        message: `You canceled your appointment with ${appointment.doctorName || "your doctor"} on ${appointment.date} at ${appointment.time}.`,
        link: "/appointments",
        meta: { appointmentId: String(appointment._id) },
      },
      appointment.doctorId
        ? {
            recipientRole: "doctor",
            recipientId: String(appointment.doctorId),
            type: "warning",
            category: "appointment",
            title: "Patient Canceled Appointment",
            message: `${appointment.patientName || "A patient"} canceled their appointment for ${appointment.date} at ${appointment.time}.`,
            link: `/doctor-admin/${String(appointment.doctorId)}/appointments`,
            meta: { appointmentId: String(appointment._id) },
          }
        : null,
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "warning",
        category: "appointment",
        title: "Patient Canceled Booking",
        message: `${appointment.patientName || "Patient"} canceled appointment with ${appointment.doctorName || "doctor"} (${appointment.date} at ${appointment.time}).`,
        link: "/appointments",
        meta: { appointmentId: String(appointment._id) },
      },
    ]);
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function rescheduleMyAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment id" });
    }
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }
    if (String(appointment.createdBy) !== String(req.clerkUserId)) {
      return res.status(403).json({ success: false, message: "Not authorized to reschedule this appointment" });
    }
    if (["Completed", "Canceled"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "Cannot reschedule a completed or canceled appointment",
      });
    }

    const body = req.body || {};
    const date = String(body.date ?? appointment.date).trim();
    const time = String(body.time ?? appointment.time).trim();
    if (!isDate(date) || !time) {
      return res.status(400).json({
        success: false,
        message: "A valid date (YYYY-MM-DD) and time are required",
      });
    }
    if (date === appointment.date && time === String(appointment.time)) {
      return res.status(400).json({
        success: false,
        message: "Choose a different date or time slot to reschedule",
      });
    }

    const doctor = await Doctor.findById(appointment.doctorId);
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }
    if (doctor.availability === "Unavailable") {
      return res.status(409).json({ success: false, message: "Doctor is currently unavailable" });
    }

    await expirePendingSlotBookings(
      Appointment,
      { doctorId: appointment.doctorId, date, time },
      { isService: false },
    );

    const conflict = await Appointment.exists({
      _id: { $ne: appointment._id },
      doctorId: appointment.doctorId,
      date,
      time,
      status: { $ne: "Canceled" },
    });
    if (conflict) {
      return res.status(409).json({ success: false, message: "This appointment slot is already booked" });
    }

    appointment.rescheduledTo = { date, time };
    appointment.date = date;
    appointment.time = time;
    appointment.status = "Rescheduled";

    try {
      await appointment.save();
    } catch (saveError) {
      if (saveError?.code === 11000) {
        return res.status(409).json({ success: false, message: "This appointment slot is already booked" });
      }
      throw saveError;
    }

    await notifyMany([
      {
        recipientRole: "patient",
        recipientId: String(req.clerkUserId),
        type: "info",
        category: "appointment",
        title: "Appointment Rescheduled",
        message: `Your appointment with ${appointment.doctorName || doctor.name} has been moved to ${date} at ${time}.`,
        link: "/appointments",
        meta: { appointmentId: String(appointment._id) },
      },
      appointment.doctorId
        ? {
            recipientRole: "doctor",
            recipientId: String(appointment.doctorId),
            type: "info",
            category: "appointment",
            title: "Appointment Rescheduled by Patient",
            message: `${appointment.patientName || "Patient"} rescheduled their appointment to ${date} at ${time}.`,
            link: `/doctor-admin/${String(appointment.doctorId)}/appointments`,
            meta: { appointmentId: String(appointment._id) },
          }
        : null,
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "info",
        category: "appointment",
        title: "Doctor Booking Rescheduled",
        message: `${appointment.patientName || "Patient"} rescheduled ${appointment.doctorName || doctor.name} to ${date} at ${time}.`,
        link: "/appointments",
        meta: { appointmentId: String(appointment._id) },
      },
    ]);

    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function confirmAppointmentPayment(req, res, next) {
  try {
    const txRef = String(
      req.body?.tx_ref ||
        req.body?.txRef ||
        req.body?.trx_ref ||
        req.query?.tx_ref ||
        req.query?.txRef ||
        req.query?.trx_ref ||
        "",
    ).trim();
    const appointmentId = String(
      req.body?.appointmentId || req.query?.appointmentId || "",
    ).trim();
    const sessionId = String(
      req.body?.session_id ||
        req.body?.sessionId ||
        req.query?.session_id ||
        req.query?.sessionId ||
        "",
    ).trim();

    if (txRef || appointmentId) {
      if (appointmentId && !isValidId(appointmentId)) {
        return res.status(400).json({ success: false, message: "Invalid appointment id" });
      }
      const query = txRef
        ? { "payment.txRef": txRef, createdBy: req.clerkUserId }
        : { _id: appointmentId, createdBy: req.clerkUserId };
      const existing = await Appointment.findOne(query);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Appointment not found for this payment reference",
        });
      }
      const result = await confirmChapaRecordPayment(
        Appointment,
        existing,
        txRef || existing.payment?.txRef,
        { isService: false },
      );
      if (!result.ok) {
        return res.status(result.status || 409).json({
          success: false,
          message: result.message,
        });
      }
      return res.json({
        success: true,
        appointment: result.appointment,
        data: result.appointment,
        alreadyPaid: Boolean(result.alreadyPaid),
      });
    }

    if (!sessionId) {
      return res.status(400).json({
        success: false,
        message: "tx_ref, appointmentId, or session_id is required",
      });
    }
    if (!stripe) return paymentError(res, "Stripe is not configured on the server");
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid") {
      return res.status(409).json({ success: false, message: "Payment has not completed" });
    }
    const appointment = await Appointment.findOneAndUpdate(
      { sessionId, createdBy: req.clerkUserId },
      {
        $set: {
          status: "Confirmed",
          "payment.status": "Paid",
          "payment.providerId": String(session.payment_intent || ""),
          paidAt: new Date(),
        },
      },
      { new: true },
    );
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found for this payment session" });
    }
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    if (error instanceof ChapaApiError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
}

export async function updatePaymentFromWebhook(session) {
  if (!session?.id || session.payment_status !== "paid") return null;
  return Appointment.findOneAndUpdate(
    { sessionId: session.id },
    {
      $set: {
        status: "Confirmed",
        "payment.status": "Paid",
        "payment.providerId": String(session.payment_intent || ""),
        paidAt: new Date(),
      },
    },
    { new: true },
  );
}
