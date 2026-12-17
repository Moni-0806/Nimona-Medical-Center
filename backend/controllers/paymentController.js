import Appointment from "../models/Appointment.js";
import ServiceAppointment from "../models/serviceAppointment.js";
import {
  getPaymentCurrency,
  isChapaConfigured,
  verifyChapaPaymentData,
  verifyChapaSignature,
  verifyTransaction,
} from "../config/chapa.js";
import { notifyMany } from "./notificationController.js";

function getTxRefFromRecord(record) {
  return String(record?.payment?.txRef || "").trim();
}

export async function confirmChapaRecordPayment(
  Model,
  record,
  txRef,
  { isService = false, verifyFn = verifyTransaction } = {},
) {
  if (!record) {
    return { ok: false, status: 404, message: "Appointment not found" };
  }
  if (record.payment?.status === "Paid") {
    return { ok: true, appointment: record, alreadyPaid: true };
  }
  if (!isChapaConfigured()) {
    return {
      ok: false,
      status: 503,
      message: "Chapa online payment is not configured on the server",
    };
  }

  const targetTxRef = String(txRef || getTxRefFromRecord(record)).trim();
  if (!targetTxRef) {
    return {
      ok: false,
      status: 400,
      message: "Transaction reference (tx_ref) is missing for this appointment",
    };
  }

  const verifyPayload = await verifyFn(targetTxRef);
  const expectedAmount = record.payment?.amount ?? record.fees ?? 0;
  const expectedCurrency = record.payment?.currency || getPaymentCurrency();
  const verification = verifyChapaPaymentData(verifyPayload, {
    expectedTxRef: targetTxRef,
    expectedAmount,
    expectedCurrency,
  });

  if (!verification.ok) {
    return {
      ok: false,
      status: 409,
      message: verification.reason || "Payment has not completed",
    };
  }

  const now = new Date();
  const updateSet = {
    status: "Confirmed",
    "payment.status": "Paid",
    "payment.provider": "chapa",
    "payment.providerId": verification.reference,
    "payment.providerReference": verification.reference,
    "payment.mode": verification.mode,
    "payment.currency": verification.currency,
    ...(isService ? { "payment.paidAt": now } : { paidAt: now }),
  };

  let updated = await Model.findOneAndUpdate(
    { _id: record._id, "payment.status": { $ne: "Paid" } },
    { $set: updateSet },
    { new: true },
  );

  if (!updated) {
    updated = await Model.findById(record._id);
    if (updated?.payment?.status === "Paid") {
      return { ok: true, appointment: updated, alreadyPaid: true };
    }
    return {
      ok: false,
      status: 409,
      message: "Unable to finalize payment status",
    };
  }

  const label = isService
    ? updated.serviceName || "service"
    : updated.doctorName || "doctor";
  const amountPaid = updated.payment?.amount ?? updated.fees ?? 0;
  await notifyMany([
    updated.createdBy
      ? {
          recipientRole: "patient",
          recipientId: String(updated.createdBy),
          type: "success",
          category: "payment",
          title: "Online Payment Confirmed",
          message: `ETB ${amountPaid} payment for ${label} (${updated.date}) was verified via Chapa. Your booking is confirmed.`,
          link: "/appointments",
          meta: { bookingId: String(updated._id), txRef: targetTxRef },
        }
      : null,
    !isService && updated.doctorId
      ? {
          recipientRole: "doctor",
          recipientId: String(updated.doctorId),
          type: "success",
          category: "payment",
          title: "Appointment Paid & Confirmed",
          message: `${updated.patientName || "Patient"} completed ETB ${amountPaid} payment for ${updated.date} at ${updated.time}.`,
          link: `/doctor-admin/${String(updated.doctorId)}/appointments`,
          meta: { appointmentId: String(updated._id), txRef: targetTxRef },
        }
      : null,
    {
      recipientRole: "admin",
      recipientId: "admin",
      type: "success",
      category: "payment",
      title: "Online Payment Received",
      message: `${updated.patientName || "Patient"} completed ETB ${amountPaid} Chapa payment for ${label}.`,
      link: isService ? "/service-appointments" : "/appointments",
      meta: { bookingId: String(updated._id), txRef: targetTxRef },
    },
  ]);

  return { ok: true, appointment: updated, alreadyPaid: false };
}

export async function expirePendingSlotBookings(
  Model,
  slotFilter,
  { isService = false, verifyFn = verifyTransaction } = {},
) {
  if (typeof Model?.find !== "function") return 0;

  const now = new Date();
  const expired = await Model.find({
    ...slotFilter,
    status: "Pending",
    "payment.method": "Online",
    "payment.status": "Pending",
    "payment.expiresAt": { $lte: now },
  });

  if (!Array.isArray(expired) || !expired.length) return 0;

  let canceledCount = 0;
  for (const record of expired) {
    const txRef = getTxRefFromRecord(record);
    if (txRef && isChapaConfigured()) {
      try {
        const result = await confirmChapaRecordPayment(Model, record, txRef, {
          isService,
          verifyFn,
        });
        if (result.ok) continue;
      } catch {
        // Treat transient verify errors on expired checkouts carefully; only cancel if still pending below.
      }
    }

    const updated = await Model.findOneAndUpdate(
      { _id: record._id, status: "Pending", "payment.status": "Pending" },
      { $set: { status: "Canceled", "payment.status": "Canceled" } },
      { new: true },
    );
    if (updated) {
      canceledCount += 1;
      await notifyMany([
        record.createdBy
          ? {
              recipientRole: "patient",
              recipientId: String(record.createdBy),
              type: "warning",
              category: "payment",
              title: "Unpaid Online Booking Expired",
              message: `Your unpaid online reservation for ${record.date} expired and the slot has been released.`,
              link: "/appointments",
              meta: { bookingId: String(record._id) },
            }
          : null,
        {
          recipientRole: "admin",
          recipientId: "admin",
          type: "info",
          category: "payment",
          title: "Expired Unpaid Slot Released",
          message: `Pending online booking for ${record.patientName || "patient"} (${record.date}) expired and was released.`,
          link: isService ? "/service-appointments" : "/appointments",
          meta: { bookingId: String(record._id) },
        },
      ]);
    }
  }
  return canceledCount;
}

export async function expirePendingBookings({
  AppointmentModel = Appointment,
  ServiceAppointmentModel = ServiceAppointment,
  verifyFn = verifyTransaction,
} = {}) {
  const [doctorCanceled, serviceCanceled] = await Promise.all([
    expirePendingSlotBookings(AppointmentModel, {}, { isService: false, verifyFn }),
    expirePendingSlotBookings(ServiceAppointmentModel, {}, { isService: true, verifyFn }),
  ]);
  return { doctorCanceled, serviceCanceled };
}

async function processChapaTxRef(
  txRef,
  {
    AppointmentModel = Appointment,
    ServiceAppointmentModel = ServiceAppointment,
    verifyFn = verifyTransaction,
  } = {},
) {
  if (!txRef) return null;

  const appointment = await AppointmentModel.findOne({ "payment.txRef": txRef });
  if (appointment) {
    return confirmChapaRecordPayment(AppointmentModel, appointment, txRef, {
      isService: false,
      verifyFn,
    });
  }

  const serviceAppointment = await ServiceAppointmentModel.findOne({
    "payment.txRef": txRef,
  });
  if (serviceAppointment) {
    return confirmChapaRecordPayment(
      ServiceAppointmentModel,
      serviceAppointment,
      txRef,
      { isService: true, verifyFn },
    );
  }

  return null;
}

export async function chapaWebhook(req, res) {
  if (!isChapaConfigured()) {
    return res.status(503).json({
      success: false,
      message: "Chapa webhook is not configured",
    });
  }

  const signature = req.get("x-chapa-signature") || req.get("chapa-signature");
  if (!verifyChapaSignature(req.body, signature)) {
    return res.status(401).json({
      success: false,
      message: "Invalid Chapa webhook signature",
    });
  }

  let payload = {};
  try {
    if (Buffer.isBuffer(req.body)) {
      payload = JSON.parse(req.body.toString("utf8") || "{}");
    } else if (typeof req.body === "string") {
      payload = JSON.parse(req.body || "{}");
    } else if (req.body && typeof req.body === "object") {
      payload = req.body;
    }
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON webhook payload",
    });
  }

  const txRef = String(
    payload?.tx_ref || payload?.trx_ref || payload?.data?.tx_ref || "",
  ).trim();
  if (!txRef) {
    return res.status(200).json({ received: true });
  }

  try {
    await processChapaTxRef(txRef);
  } catch (error) {
    console.error("Chapa webhook processing error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to verify Chapa webhook transaction",
    });
  }

  return res.status(200).json({ received: true });
}

export async function chapaCallback(req, res) {
  if (!isChapaConfigured()) {
    return res.status(503).json({
      success: false,
      message: "Chapa is not configured",
    });
  }

  const txRef = String(
    req.query?.trx_ref ||
      req.query?.tx_ref ||
      req.body?.trx_ref ||
      req.body?.tx_ref ||
      "",
  ).trim();
  if (!txRef) {
    return res.status(400).json({
      success: false,
      message: "tx_ref is required",
    });
  }

  try {
    const result = await processChapaTxRef(txRef);
    return res.status(200).json({
      received: true,
      verified: Boolean(result?.ok),
    });
  } catch (error) {
    console.error("Chapa callback verification error:", error.message);
    return res.status(502).json({
      success: false,
      message: "Could not verify Chapa callback transaction",
    });
  }
}

export { processChapaTxRef };
