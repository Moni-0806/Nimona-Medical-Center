import { getAuth } from "@clerk/express";
import Doctor from "../models/Doctor.js";
import { verifyDoctorToken } from "./auth.js";
import { verifyAdminToken } from "./adminAuth.js";

function bearerToken(req) {
  const authorization = req.get?.("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : "";
}

export async function requireNotificationAuth(req, res, next) {
  const requestedRole = String(
    req.get?.("x-notify-role") || req.query?.role || "",
  )
    .trim()
    .toLowerCase();
  const token = bearerToken(req);

  if (!requestedRole || requestedRole === "admin") {
    const adminPayload = verifyAdminToken(token);
    if (adminPayload) {
      req.notifyRole = "admin";
      req.notifyRecipientId = "admin";
      req.adminEmail = adminPayload.sub;
      return next();
    }
    if (requestedRole === "admin") {
      return res.status(401).json({
        success: false,
        message: "Valid admin authentication is required",
      });
    }
  }

  if (!requestedRole || requestedRole === "doctor") {
    const doctorPayload = verifyDoctorToken(token);
    if (doctorPayload) {
      const exists = await Doctor.exists({ _id: doctorPayload.sub });
      if (!exists) {
        return res.status(401).json({
          success: false,
          message: "Doctor account is no longer available",
        });
      }
      req.notifyRole = "doctor";
      req.notifyRecipientId = String(doctorPayload.sub);
      req.doctorId = doctorPayload.sub;
      return next();
    }
    if (requestedRole === "doctor") {
      return res.status(401).json({
        success: false,
        message: "Valid doctor authentication is required",
      });
    }
  }

  if (!requestedRole || requestedRole === "patient") {
    try {
      const auth = getAuth(req);
      if (auth?.userId) {
        req.notifyRole = "patient";
        req.notifyRecipientId = String(auth.userId);
        req.clerkUserId = auth.userId;
        return next();
      }
    } catch {
      // fall through to 401
    }
  }

  return res.status(401).json({
    success: false,
    message: "Authentication required for notifications",
  });
}
