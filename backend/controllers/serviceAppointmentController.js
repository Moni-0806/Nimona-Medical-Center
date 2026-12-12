import ServiceAppointment from "../models/serviceAppointment.js";
import Service from "../models/Service.js";
import { stripe, getFrontendBase } from "../config/stripe.js";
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
    appointment = await ServiceAppointment.create({
      patientName: String(body.patientName).trim(),
      mobile: String(body.mobile).trim(),
      age: body.age === "" || body.age === undefined ? null : Number(body.age),
      gender: body.gender || "",
      email: body.email || "",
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
        paidAt: isFree ? new Date() : null,
        meta: body.meta && typeof body.meta === "object" ? body.meta : {},
      },
      notes: body.notes || "",
      createdBy: req.clerkUserId,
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
      return res.status(503).json({ success: false, message: "Stripe is not configured on the server" });
    }
    const frontendBase = getFrontendBase(req);
    if (!frontendBase) {
      await appointment.deleteOne();
      appointment = null;
      return res.status(500).json({ success: false, message: "Frontend URL could not be determined. Set FRONTEND_URL." });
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
              product_data: {
                name: `Service: ${service.name.slice(0, 60)}`,
                description: `Appointment on ${body.date} at ${time.hour}:${String(time.minute).padStart(2, "0")} ${time.ampm}`,
              },
              unit_amount: Math.round(fee * 100),
            },
            quantity: 1,
          },
        ],
        success_url: `${frontendBase}/service-appointment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${frontendBase}/service-appointment/cancel`,
        metadata: {
          appointmentId: String(appointment._id),
          serviceId: String(service._id),
          clerkUserId: req.clerkUserId,
        },
      });
      appointment.payment.sessionId = session.id;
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
    return res.json({ success: true, appointment, data: appointment });
  } catch (error) {
    return next(error);
  }
}

export async function cancelServiceAppointment(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid appointment id" });
    const appointment = await ServiceAppointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ success: false, message: "Service appointment not found" });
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
    const sessionId = req.body?.session_id || req.body?.sessionId || req.query.session_id || req.query.sessionId;
    if (!sessionId) return res.status(400).json({ success: false, message: "session_id is required" });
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
