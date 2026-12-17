import crypto from "node:crypto";
import { getAuth } from "@clerk/express";
import Doctor from "../models/Doctor.js";

const TOKEN_TTL_SECONDS = 12 * 60 * 60;

function signingKey() {
  const secret =
    process.env.DOCTOR_JWT_SECRET ||
    process.env.CLERK_SECRET_KEY ||
    process.env.MONGODB_URI;
  if (!secret) {
    throw new Error(
      "Set DOCTOR_JWT_SECRET or CLERK_SECRET_KEY to enable doctor authentication",
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

function sign(value) {
  return crypto
    .createHmac("sha256", signingKey())
    .update(value)
    .digest("base64url");
}

export function createDoctorToken(doctorId) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: String(doctorId),
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
      role: "doctor",
    }),
  ).toString("base64url");
  const content = `${header}.${payload}`;
  return `${content}.${sign(content)}`;
}

export function verifyDoctorToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const content = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(content));
  const actual = Buffer.from(parts[2]);
  if (
    expected.length !== actual.length ||
    !crypto.timingSafeEqual(expected, actual)
  ) {
    return null;
  }

  try {
    const header = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8"),
    );
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    );
    if (
      header.alg !== "HS256" ||
      payload.role !== "doctor" ||
      !payload.sub ||
      !payload.exp ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function requireDoctorAuth(req, res, next) {
  const authorization = req.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  const payload = match ? verifyDoctorToken(match[1]) : null;
  if (!payload) {
    return res.status(401).json({
      success: false,
      message: "Valid doctor authentication is required",
    });
  }
  if (!(await Doctor.exists({ _id: payload.sub }))) {
    return res.status(401).json({
      success: false,
      message: "Doctor account is no longer available",
    });
  }
  req.doctorId = payload.sub;
  next();
}

export function requireDoctorOwner(req, res, next) {
  if (String(req.doctorId) !== String(req.params.id || req.params.doctorId)) {
    return res.status(403).json({
      success: false,
      message: "Not authorized for this doctor",
    });
  }
  next();
}

export function requireClerkAuth(req, res, next) {
  try {
    const auth = getAuth(req);
    if (!auth?.userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }
    req.clerkUserId = auth.userId;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }
}

export function optionalClerkAuth(req, res, next) {
  try {
    req.clerkUserId = getAuth(req)?.userId || null;
  } catch {
    req.clerkUserId = null;
  }
  next();
}
