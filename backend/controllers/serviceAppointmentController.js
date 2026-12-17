import mongoose from "mongoose";
import ServiceAppointment from "../models/serviceAppointment.js";
import Service from "../models/Service.js";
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
import { escapeRegex, isValidId, pagination } from "./helpers.js";

const isDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date || ""));

function parseTime(value) {
  const match = String(value || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const ampm = match[3].toUpperCase();
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
  return { hour, minute, ampm };
}

function appointmentTime(reqBody) {
  if (reqBody.hour !== undefined && reqBody.minute !== undefined && reqBody.ampm) {
    const hour = Number(reqBody.hour);
    const minute = Number(reqBody.minute);
    const ampm = String(reqBody.ampm).toUpperCase();
    if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59 && ["AM", "PM"].includes(ampm)) {
      return { hour, minute, ampm };
    }
    return null;
  }
  return parseTime(reqBody.time);
}

export async function createServiceAppointment(req, res, next) {
  let appointment;
  try {
    const body = req.body || {};
    if (!isValidId(body.serviceId)) {
      return res.status(400).json({ success: false, message: "A valid serviceId is required" });
    }
    if (!String(body.patientName || "").trim() || !String(body.mobile || "").trim()) {
      return res.status(400).json({ success: false, message: "patientName and mobile are required" });
    }
    if (!isDate(body.date)) {
      return res.status(400).json({ success: false, message: "date must be YYYY-MM-DD" });
    }
    const time = appointmentTime(body);
    if (!time) {
      return res.status(400).json({ success: false, message: "Provide time or hour, minute, and AM/PM" });
    }
    const service = await Service.findById(body.serviceId);
    if (!service) return res.status(404).json({ success: false, message: "Service not found" });
    if (!service.available) return res.status(409).json({ success: false, message: "Service is currently unavailable" });
    await expirePendingSlotBookings(
      ServiceAppointment,
      {
        serviceId: service._id,
        date: body.date,
        hour: time.hour,
        minute: time.minute,
        ampm: time.ampm,
      },
      { isService: true },
    );

    const existing = await ServiceAppointment.exists({
      serviceId: service._id,
      date: body.date,
      hour: time.hour,
      minute: time.minute,
      ampm: time.ampm,
      status: { $ne: "Canceled" },
    });
    if (existing) return res.status(409).json({ success: false, message: "This service appointment slot is already booked" });

    const fee = Number(service.price || 0);
    const method = String(body.paymentMethod || "Online").toLowerCase() === "cash" ? "Cash" : "Online";
    const isFree = fee === 0;
    const currency = getPaymentCurrency();
    const appointmentId = new mongoose.Types.ObjectId();
    const txRef = !isFree && method === "Online" ? generateTxRef("nmc-svc", appointmentId) : null;
    const expiresAt =
      !isFree && method === "Online"
        ? new Date(Date.now() + getCheckoutExpiryMinutes() * 60 * 1000)
        : null;

    if (!isFree && method === "Online") {
      if (!isChapaConfigured()) {
        return res.status(503).json({
          success: false,
          message: "Chapa online payment is not configured on the server",
        });
      }
      if (!getFrontendBase(req)) {
        return res.status(500).json({
          success: false,
          message: "Frontend URL could not be determined. Set FRONTEND_URL.",
        });
      }
    }

    try {
      appointment = await ServiceAppointment.create({
        _id: appointmentId,
        patientName: String(body.patientName).trim(),
        mobile: String(body.mobile).trim(),
        age: body.age === "" || body.age === undefined ? null : Number(body.age),
        gender: body.gender || "",
        email: sanitizeEmail(body.email) || "",
        serviceId: service._id,
        serviceName: service.name,
        serviceImage: {
          url: service.imageUrl || body.serviceImageUrl || "",
          publicId: service.imagePublicId || body.serviceImagePublicId || "",
        },
        fees: fee,
        date: body.date,
        ...time,
        status: isFree ? "Confirmed" : "Pending",
        payment: {
          method,
          status: isFree ? "Paid" : "Pending",
          amount: fee,
          provider: isFree ? "free" : method === "Cash" ? "cash" : "chapa",
          txRef,
          currency,
          expiresAt,
          paidAt: isFree ? new Date() : null,
          meta: body.meta && typeof body.meta === "object" ? body.meta : {},
        },
        notes: body.notes || "",
        createdBy: req.clerkUserId,
      });
    } catch (createError) {
      if (createError?.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "This service appointment slot is already booked",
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
          category: "service",
          title: "Service Appointment Booked",
          message: `Your ${isFree ? "complimentary" : "Cash"} booking for ${service.name} is scheduled on ${body.date} at ${time.hour}:${String(time.minute).padStart(2, "0")} ${time.ampm}.`,
          link: "/appointments",
          meta: { serviceAppointmentId: String(appointment._id || appointmentId) },
        },
        {
          recipientRole: "admin",
          recipientId: "admin",
          type: "info",
          category: "service",
          title: "New Service Booking",
          message: `${String(body.patientName).trim()} booked ${service.name} on ${body.date} at ${time.hour}:${String(time.minute).padStart(2, "0")} ${time.ampm}.`,
          link: "/service-appointments",
          meta: { serviceAppointmentId: String(appointment._id || appointmentId) },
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
        return_url: `${frontendBase}/service-appointment/success?tx_ref=${encodeURIComponent(txRef)}`,
        ...(backendBase
          ? { callback_url: `${backendBase}/api/payments/chapa/callback` }
          : {}),
        customization: sanitizeCustomization(
          "Nimona Medical",
          `Service ${service.name} on ${body.date}`,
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
          title: "Complete Online Service Payment",
          message: `Slot held for ${service.name} on ${body.date}. Complete your ETB ${fee} Chapa payment to confirm.`,
          link: "/appointments",
          meta: { serviceAppointmentId: String(appointment._id || appointmentId), txRef },
        },
        {
          recipientRole: "admin",
          recipientId: "admin",
          type: "info",
          category: "service",
          title: "Pending Online Service Booking",
          message: `${String(body.patientName).trim()} initiated an online booking for ${service.name} on ${body.date}.`,
          link: "/service-appointments",
          meta: { serviceAppointmentId: String(appointment._id || appointmentId), txRef },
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

export async function getServiceAppointments(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query, 50, 200);
    const filter = {};
    for (const key of ["serviceId", "mobile", "status"]) {
      if (req.query[key]) filter[key] = req.query[key];
    }
    const search = String(req.query.search || "").trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ patientName: regex }, { mobile: regex }, { notes: regex }];
    }
    const [appointments, total] = await Promise.all([
      ServiceAppointment.find(filter)
        .populate("serviceId", "name imageUrl price")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      ServiceAppointment.countDocuments(filter),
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

export async function getMyServiceAppointments(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query, 100, 200);
    const [appointments, total] = await Promise.all([
      ServiceAppointment.find({ createdBy: req.clerkUserId })
        .populate("serviceId", "name imageUrl price")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      ServiceAppointment.countDocuments({ createdBy: req.clerkUserId }),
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

export async function updateServiceAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid appointment id" });
    const appointment = await ServiceAppointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ success: false, message: "Service appointment not found" });
    const body = req.body || {};
    if (body.status !== undefined) {
      if (!["Pending", "Confirmed", "Rescheduled", "Completed", "Canceled"].includes(body.status)) {
        return res.status(400).json({ success: false, message: "Invalid appointment status" });
      }
      if (appointment.status === "Completed" && body.status !== "Completed") {
        return res.status(400).json({ success: false, message: "Cannot change a completed appointment" });
      }
      appointment.status = body.status;
    }
    if (body.notes !== undefined) appointment.notes = String(body.notes);
    if (body.rescheduledTo !== undefined) {
      const { date, time: timeValue } = body.rescheduledTo || {};
      if (date && !isDate(date)) {
        return res.status(400).json({ success: false, message: "rescheduledTo.date must be YYYY-MM-DD" });
      }
      const parsed = timeValue ? parseTime(timeValue) : null;
      if (timeValue && !parsed) {
        return res.status(400).json({ success: false, message: "rescheduledTo.time must use h:mm AM/PM format" });
      }
      if (date) appointment.date = date;
      if (parsed) {
        appointment.hour = parsed.hour;
        appointment.minute = parsed.minute;
        appointment.ampm = parsed.ampm;
      }
      appointment.rescheduledTo = {
        date: date || appointment.date,
        hour: parsed?.hour ?? appointment.hour,
        minute: parsed?.minute ?? appointment.minute,
        ampm: parsed?.ampm ?? appointment.ampm,
      };
      if (body.status === undefined) appointment.status = "Rescheduled";
    }
    await appointment.save();
    if (appointment.createdBy) {
      const statusType =
        appointment.status === "Canceled"
          ? "warning"
          : appointment.status === "Rescheduled"
            ? "info"
            : "success";
      await notifyMany([
        {
          recipientRole: "patient",
          recipientId: String(appointment.createdBy),
          type: statusType,
          category: "service",
          title: `Service Booking ${appointment.status}`,
          message: `Your ${appointment.serviceName} booking on ${appointment.date} is now ${appointment.status}.`,
          link: "/appointments",
          meta: { serviceAppointmentId: String(appointment._id) },
        },
      ]);
    }
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

function applyServiceCancelTransition(appointment) {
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

export async function cancelServiceAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid appointment id" });
    const appointment = await ServiceAppointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ success: false, message: "Service appointment not found" });
    const errMessage = applyServiceCancelTransition(appointment);
    if (errMessage) {
      return res.status(400).json({ success: false, message: errMessage });
    }
    await appointment.save();
    if (appointment.createdBy) {
      await notifyMany([
        {
          recipientRole: "patient",
          recipientId: String(appointment.createdBy),
          type: "warning",
          category: "service",
          title: "Service Booking Canceled",
          message: `Your ${appointment.serviceName} booking on ${appointment.date} was canceled by clinic administration.`,
          link: "/appointments",
          meta: { serviceAppointmentId: String(appointment._id) },
        },
      ]);
    }
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function cancelMyServiceAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment id" });
    }
    const appointment = await ServiceAppointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Service appointment not found" });
    }
    if (String(appointment.createdBy) !== String(req.clerkUserId)) {
      return res.status(403).json({ success: false, message: "Not authorized to cancel this service appointment" });
    }
    const errMessage = applyServiceCancelTransition(appointment);
    if (errMessage) {
      return res.status(400).json({ success: false, message: errMessage });
    }
    await appointment.save();
    await notifyMany([
      {
        recipientRole: "patient",
        recipientId: String(req.clerkUserId),
        type: "warning",
        category: "service",
        title: "Service Booking Canceled",
        message: `You canceled your ${appointment.serviceName} booking on ${appointment.date}.`,
        link: "/appointments",
        meta: { serviceAppointmentId: String(appointment._id) },
      },
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "warning",
        category: "service",
        title: "Patient Canceled Service Booking",
        message: `${appointment.patientName || "Patient"} canceled ${appointment.serviceName} on ${appointment.date}.`,
        link: "/service-appointments",
        meta: { serviceAppointmentId: String(appointment._id) },
      },
    ]);
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function rescheduleMyServiceAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid appointment id" });
    }
    const appointment = await ServiceAppointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Service appointment not found" });
    }
    if (String(appointment.createdBy) !== String(req.clerkUserId)) {
      return res.status(403).json({ success: false, message: "Not authorized to reschedule this service appointment" });
    }
    if (["Completed", "Canceled"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "Cannot reschedule a completed or canceled appointment",
      });
    }

    const body = req.body || {};
    const date = String(body.date ?? appointment.date).trim();
    if (!isDate(date)) {
      return res.status(400).json({ success: false, message: "date must be YYYY-MM-DD" });
    }
    const time = appointmentTime(body);
    if (!time) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid time in h:mm AM/PM format",
      });
    }
    if (
      date === appointment.date &&
      time.hour === appointment.hour &&
      time.minute === appointment.minute &&
      time.ampm === appointment.ampm
    ) {
      return res.status(400).json({
        success: false,
        message: "Choose a different date or time slot to reschedule",
      });
    }

    const service = await Service.findById(appointment.serviceId);
    if (!service) {
      return res.status(404).json({ success: false, message: "Service not found" });
    }
    if (!service.available) {
      return res.status(409).json({ success: false, message: "Service is currently unavailable" });
    }

    await expirePendingSlotBookings(
      ServiceAppointment,
      {
        serviceId: appointment.serviceId,
        date,
        hour: time.hour,
        minute: time.minute,
        ampm: time.ampm,
      },
      { isService: true },
    );

    const conflict = await ServiceAppointment.exists({
      _id: { $ne: appointment._id },
      serviceId: appointment.serviceId,
      date,
      hour: time.hour,
      minute: time.minute,
      ampm: time.ampm,
      status: { $ne: "Canceled" },
    });
    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "This service appointment slot is already booked",
      });
    }

    appointment.rescheduledTo = { date, ...time };
    appointment.date = date;
    appointment.hour = time.hour;
    appointment.minute = time.minute;
    appointment.ampm = time.ampm;
    appointment.status = "Rescheduled";

    try {
      await appointment.save();
    } catch (saveError) {
      if (saveError?.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "This service appointment slot is already booked",
        });
      }
      throw saveError;
    }

    const formattedTime = `${time.hour}:${String(time.minute).padStart(2, "0")} ${time.ampm}`;
    await notifyMany([
      {
        recipientRole: "patient",
        recipientId: String(req.clerkUserId),
        type: "info",
        category: "service",
        title: "Service Booking Rescheduled",
        message: `Your ${appointment.serviceName} booking has been moved to ${date} at ${formattedTime}.`,
        link: "/appointments",
        meta: { serviceAppointmentId: String(appointment._id) },
      },
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "info",
        category: "service",
        title: "Service Booking Rescheduled",
        message: `${appointment.patientName || "Patient"} rescheduled ${appointment.serviceName} to ${date} at ${formattedTime}.`,
        link: "/service-appointments",
        meta: { serviceAppointmentId: String(appointment._id) },
      },
    ]);

    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function getServiceAppointmentStats(req, res, next) {
  try {
    const stats = await Service.aggregate([
      {
        $lookup: {
          from: "serviceappointments",
          localField: "_id",
          foreignField: "serviceId",
          as: "appointments",
        },
      },
      {
        $addFields: {
          totalAppointments: { $size: "$appointments" },
          completed: {
            $size: {
              $filter: {
                input: "$appointments",
                as: "appointment",
                cond: { $eq: ["$$appointment.status", "Completed"] },
              },
            },
          },
          canceled: {
            $size: {
              $filter: {
                input: "$appointments",
                as: "appointment",
                cond: { $eq: ["$$appointment.status", "Canceled"] },
              },
            },
          },
          earning: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: "$appointments",
                    as: "appointment",
                    cond: { $eq: ["$$appointment.payment.status", "Paid"] },
                  },
                },
                as: "appointment",
                in: { $ifNull: ["$$appointment.fees", 0] },
              },
            },
          },
        },
      },
      {
        $project: {
          name: 1,
          price: 1,
          image: "$imageUrl",
          totalAppointments: 1,
          completed: 1,
          canceled: 1,
          earning: 1,
        },
      },
      { $sort: { name: 1 } },
    ]);
    return res.json({ success: true, data: stats, services: stats });
  } catch (error) {
    return next(error);
  }
}

export async function confirmServicePayment(req, res, next) {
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
      const existing = await ServiceAppointment.findOne(query);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Service appointment not found for this payment reference",
        });
      }
      const result = await confirmChapaRecordPayment(
        ServiceAppointment,
        existing,
        txRef || existing.payment?.txRef,
        { isService: true },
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
    if (!stripe) return res.status(503).json({ success: false, message: "Stripe is not configured on the server" });
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid") {
      return res.status(409).json({ success: false, message: "Payment has not completed" });
    }
    const appointment = await ServiceAppointment.findOneAndUpdate(
      { "payment.sessionId": sessionId, createdBy: req.clerkUserId },
      {
        $set: {
          "payment.status": "Paid",
          "payment.providerId": String(session.payment_intent || ""),
          "payment.paidAt": new Date(),
          status: "Confirmed",
        },
      },
      { new: true },
    );
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Service appointment not found for this payment session" });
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

export async function updateServicePaymentFromWebhook(session) {
  if (!session?.id || session.payment_status !== "paid") return null;
  return ServiceAppointment.findOneAndUpdate(
    { "payment.sessionId": session.id },
    {
      $set: {
        status: "Confirmed",
        "payment.status": "Paid",
        "payment.providerId": String(session.payment_intent || ""),
        "payment.paidAt": new Date(),
      },
    },
    { new: true },
  );
}
