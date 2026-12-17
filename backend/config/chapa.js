import crypto from "node:crypto";

const DEFAULT_CHAPA_BASE_URL = "https://api.chapa.co/v1";
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export function getChapaBaseUrl() {
  return String(process.env.CHAPA_BASE_URL || DEFAULT_CHAPA_BASE_URL).replace(/\/+$/, "");
}

export function getPaymentCurrency() {
  return String(process.env.PAYMENT_CURRENCY || "ETB").trim().toUpperCase() || "ETB";
}

export function getCheckoutExpiryMinutes() {
  const parsed = Number(process.env.PAYMENT_EXPIRY_MINUTES);
  return Number.isFinite(parsed) && parsed >= 5 ? parsed : 20;
}

export function getChapaSecretKey() {
  return String(process.env.CHAPA_SECRET_KEY || "").trim();
}

export function getChapaWebhookSecret() {
  return String(process.env.CHAPA_WEBHOOK_SECRET || "").trim() || getChapaSecretKey();
}

export function validateChapaConfig() {
  const secretKey = getChapaSecretKey();
  if (!secretKey) {
    return {
      configured: false,
      valid: false,
      mode: null,
      warning: "CHAPA_SECRET_KEY is not set; online payments via Chapa are disabled.",
    };
  }
  if (secretKey.startsWith("CHAPUBK")) {
    return {
      configured: true,
      valid: false,
      mode: null,
      warning: "CHAPA_SECRET_KEY must be a Chapa secret key (CHASECK_...), not a public key.",
    };
  }
  const mode = secretKey.startsWith("CHASECK_TEST-") ? "test" : secretKey.startsWith("CHASECK-") ? "live" : null;
  if (!mode) {
    return {
      configured: true,
      valid: false,
      mode: null,
      warning: "CHAPA_SECRET_KEY format is unrecognized; expected CHASECK_TEST-... or CHASECK-...",
    };
  }
  if (process.env.NODE_ENV === "production" && mode === "test") {
    return {
      configured: true,
      valid: true,
      mode,
      warning: "CHAPA_SECRET_KEY is a test key while NODE_ENV=production.",
    };
  }
  return { configured: true, valid: true, mode, warning: null };
}

export function isChapaConfigured() {
  const status = validateChapaConfig();
  return status.configured && status.valid;
}

export function getFrontendBase(req) {
  const configured = String(process.env.FRONTEND_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");

  const origin = req?.get?.("origin");
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getBackendBase(req) {
  const configured = String(process.env.BACKEND_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");

  const host = req?.get?.("host");
  if (!host) return null;
  const proto = req?.get?.("x-forwarded-proto") || req?.protocol || "http";
  return `${proto}://${host}`;
}

export function sanitizeEmail(value) {
  const trimmed = String(value || "").trim().toLowerCase();
  return EMAIL_REGEX.test(trimmed) ? trimmed : undefined;
}

export function splitPatientName(fullName) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return { firstName: "Patient", lastName: "Patient" };
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function normalizeEthiopianPhone(mobile) {
  const cleaned = String(mobile || "").replace(/[^\d+]/g, "");
  if (!cleaned) return undefined;
  if (cleaned.startsWith("+251") && cleaned.length >= 13) {
    return `0${cleaned.slice(4)}`;
  }
  if (cleaned.startsWith("251") && cleaned.length >= 12) {
    return `0${cleaned.slice(3)}`;
  }
  if (/^0[79]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  return cleaned.replace(/\+/g, "");
}

export function sanitizeCustomization(title, description) {
  const cleanText = (text, maxLen) =>
    String(text || "")
      .replace(/[^a-zA-Z0-9\s._-]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen);

  return {
    title: cleanText(title || "Nimona Medical", 16) || "Nimona Medical",
    description: cleanText(description || "Medical appointment payment", 50) || "Medical payment",
  };
}

export function generateTxRef(prefix, id) {
  const random = crypto.randomBytes(4).toString("hex");
  return `${prefix}-${String(id)}-${Date.now()}-${random}`.slice(0, 64);
}

export class ChapaApiError extends Error {
  constructor(message, status = 502, details = null) {
    super(message);
    this.name = "ChapaApiError";
    this.status = status;
    this.details = details;
  }
}

async function chapaRequest(path, options = {}, timeoutMs = 15000) {
  const secretKey = getChapaSecretKey();
  if (!secretKey) {
    throw new ChapaApiError("Chapa online payment is not configured on the server", 503);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${getChapaBaseUrl()}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const msg =
        (typeof payload?.message === "string" && payload.message) ||
        `Chapa request failed with status ${response.status}`;
      throw new ChapaApiError(msg, response.status >= 400 && response.status < 500 ? 502 : 502, payload);
    }
    if (!payload) {
      throw new ChapaApiError("Invalid JSON response received from Chapa", 502);
    }
    return payload;
  } catch (error) {
    if (error instanceof ChapaApiError) throw error;
    if (error?.name === "AbortError") {
      throw new ChapaApiError("Chapa payment gateway timed out", 504);
    }
    throw new ChapaApiError(error?.message || "Failed to reach Chapa payment gateway", 502);
  } finally {
    clearTimeout(timer);
  }
}

export async function initializeTransaction(payload, options = {}) {
  const result = await chapaRequest(
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    options.timeoutMs,
  );
  if (
    String(result?.status || "").toLowerCase() !== "success" ||
    !result?.data?.checkout_url
  ) {
    throw new ChapaApiError(
      result?.message || "Chapa did not return a checkout URL",
      502,
      result,
    );
  }
  return result;
}

export async function verifyTransaction(txRef, options = {}) {
  if (!String(txRef || "").trim()) {
    throw new ChapaApiError("Transaction reference is required for verification", 400);
  }
  return chapaRequest(
    `/transaction/verify/${encodeURIComponent(String(txRef).trim())}`,
    { method: "GET" },
    options.timeoutMs,
  );
}

export function verifyChapaSignature(rawBody, signatureHeader) {
  const secret = getChapaWebhookSecret();
  const signature = String(signatureHeader || "").trim().toLowerCase();
  if (!secret || !signature || rawBody === undefined || rawBody === null) {
    return false;
  }
  const bufferBody = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody), "utf8");
  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(bufferBody)
    .digest("hex")
    .toLowerCase();
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const receivedBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyChapaPaymentData(
  verifyPayload,
  { expectedTxRef, expectedAmount, expectedCurrency = getPaymentCurrency() },
) {
  if (String(verifyPayload?.status || "").toLowerCase() !== "success") {
    return { ok: false, reason: "Chapa verification response status is not success" };
  }
  const data = verifyPayload?.data;
  if (!data || typeof data !== "object") {
    return { ok: false, reason: "Missing transaction data in Chapa verification response" };
  }
  const dataStatus = String(data.status || "").toLowerCase();
  if (dataStatus !== "success") {
    return { ok: false, reason: `Payment status is ${data.status || "pending"}` };
  }
  if (expectedTxRef && String(data.tx_ref || "") !== String(expectedTxRef)) {
    return { ok: false, reason: "Transaction reference mismatch" };
  }
  const paidSanteem = Math.round(Number(data.amount) * 100);
  const expectedSanteem = Math.round(Number(expectedAmount) * 100);
  if (!Number.isFinite(paidSanteem) || paidSanteem !== expectedSanteem) {
    return { ok: false, reason: "Payment amount mismatch" };
  }
  const actualCurrency = String(data.currency || "").toUpperCase();
  if (actualCurrency !== String(expectedCurrency).toUpperCase()) {
    return { ok: false, reason: "Payment currency mismatch" };
  }
  const mode = String(data.mode || "").toLowerCase();
  if (process.env.NODE_ENV === "production" && mode !== "live") {
    return { ok: false, reason: "Test-mode payment cannot confirm a production booking" };
  }
  return {
    ok: true,
    mode: mode === "live" || mode === "test" ? mode : "",
    reference: String(data.reference || data.chapa_reference || ""),
    amount: Number(data.amount),
    currency: actualCurrency,
  };
}
