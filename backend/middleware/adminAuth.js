import crypto from "node:crypto";
import { requireDoctorAuth, requireDoctorOwner } from "./auth.js";

const TOKEN_TTL_SECONDS = 8 * 60 * 60;
const TOKEN_ISSUER = "nimona-medical-center-admin";

function getJwtSecret() {
  const secret = process.env.ADMIN_JWT_SECRET || "";
  return Buffer.byteLength(secret) >= 32 ? secret : null;
}

export function getAdminCredentials() {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email || !password || !getJwtSecret()) return null;
  return { email, password };
}

function safeEqual(left, right) {
  const leftHash = crypto.createHash("sha256").update(left).digest();
  const rightHash = crypto.createHash("sha256").update(right).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

export function credentialsMatch(email, password, credentials) {
  const emailMatches = safeEqual(email, credentials.email);
  const passwordMatches = safeEqual(password, credentials.password);
  return emailMatches && passwordMatches;
}

export function createAdminToken(email) {
  const secret = getJwtSecret();
  if (!secret) {
    throw new Error("Admin JWT signing secret is not configured");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: email,
      role: "admin",
      iss: TOKEN_ISSUER,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    }),
  ).toString("base64url");
  const content = `${header}.${payload}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(content)
    .digest("base64url");
  return `${content}.${signature}`;
}

export function verifyAdminToken(token) {
  const secret = getJwtSecret();
  const parts = String(token || "").split(".");
  if (
    !secret ||
    parts.length !== 3 ||
    parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))
  ) {
    return null;
  }

  const content = `${parts[0]}.${parts[1]}`;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(content)
    .digest();
  const actual = Buffer.from(parts[2], "base64url");
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
    return null;
  }

  try {
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    if (
      header.alg !== "HS256" ||
      payload.role !== "admin" ||
      payload.iss !== TOKEN_ISSUER ||
      !payload.sub ||
      !Number.isInteger(payload.exp) ||
      payload.exp <= now
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function bearerToken(req) {
  const authorization = req.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : "";
}

export function requireAdminAuth(req, res, next) {
  const payload = verifyAdminToken(bearerToken(req));
  if (!payload) {
    return res.status(401).json({
      success: false,
      message: "Valid admin authentication is required",
    });
  }
  req.adminEmail = payload.sub;
  return next();
}

export function requireAdminOrDoctorAuth(req, res, next) {
  const payload = verifyAdminToken(bearerToken(req));
  if (payload) {
    req.adminEmail = payload.sub;
    return next();
  }
  return requireDoctorAuth(req, res, next);
}

export function requireAdminOrDoctorOwner(req, res, next) {
  const payload = verifyAdminToken(bearerToken(req));
  if (payload) {
    req.adminEmail = payload.sub;
    return next();
  }
  return requireDoctorAuth(req, res, () =>
    requireDoctorOwner(req, res, next),
  );
}

export { TOKEN_TTL_SECONDS };
