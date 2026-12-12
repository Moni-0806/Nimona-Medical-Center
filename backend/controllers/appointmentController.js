import Appointment from "../models/Appointment.js";
import Doctor from "../models/Doctor.js";
import { stripe, getFrontendBase } from "../config/stripe.js";
import {
  escapeRegex,
  isValidId,
  pagination,
} from "./helpers.js";

const appointmentStatuses = ["Pending", "Confirmed", "Completed", "Canceled", "Rescheduled"];
const isDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date || ""));

function paymentError(res) {
  return res.status(503).json({
    success: false,
    message: "Stripe is not configured on the server",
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
    appointment = await Appointment.create({
      patientName: String(body.patientName).trim(),
      mobile: String(body.mobile).trim(),
      age: body.age === "" || body.age === undefined ? null : Number(body.age),
      gender: body.gender || "",
      email: body.email || "",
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
        meta: {},
      },
      paidAt: isFree ? new Date() : null,
      notes: body.notes || "",
      createdBy: req.clerkUserId,
      owner: doctor.owner || null,
    });

    if (isFree || method === "Cash") {
      return res.status(201).json({
        success: true,
        appointment,
        checkoutUrl: null,
      });
    }
    if (!stripe) {
      await appointment.deleteOne();
      appointment = null;
      return paymentError(res);
    }
    const frontendBase = getFrontendBase(req);
    if (!frontendBase) {
      await appointment.deleteOne();
      appointment = null;
      return res.status(500).json({
        success: false,
        message: "Frontend URL could not be determined. Set FRONTEND_URL.",
      });
    }

    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        customer_email: body.email || undefined,
        line_items: [
          {
            price_data: {
              currency: (process.env.PAYMENT_CURRENCY || "etb").toLowerCase(),
              product_data: { name: `Appointment with ${doctor.name}` },
              unit_amount: Math.round(fee * 100),
            },
            quantity: 1,
          },
        ],
        success_url: `${frontendBase}/appointment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${frontendBase}/appointment/cancel`,
        metadata: {
          appointmentId: String(appointment._id),
          doctorId: String(doctor._id),
          clerkUserId: req.clerkUserId,
        },
      });
      appointment.sessionId = session.id;
      await appointment.save();
      return res.status(201).json({
        success: true,
        appointment,
        checkoutUrl: session.url || null,
      });
    } catch (error) {
      await appointment.deleteOne();
      appointment = null;
      console.error("Stripe Checkout session creation failed:", error.message);
      return res.status(502).json({ success: false, message: "Could not create a checkout session" });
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
    if (String(appointment.doctorId) !== String(req.doctorId)) {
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
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function cancelAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid appointment id" });
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ success: false, message: "Appointment not found" });
    if (appointment.status === "Completed") {
      return res.status(400).json({ success: false, message: "Cannot cancel a completed appointment" });
    }
    appointment.status = "Canceled";
    if (appointment.payment.status !== "Paid") appointment.payment.status = "Canceled";
    await appointment.save();
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function confirmAppointmentPayment(req, res, next) {
  try {
    const sessionId = req.body?.session_id || req.body?.sessionId || req.query.session_id || req.query.sessionId;
    if (!sessionId) return res.status(400).json({ success: false, message: "session_id is required" });
    if (!stripe) return paymentError(res);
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
