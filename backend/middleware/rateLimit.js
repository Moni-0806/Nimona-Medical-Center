export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 30,
  message = "Too many requests. Please wait a moment and try again.",
  keyGenerator,
} = {}) {
  const hits = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, Math.max(windowMs, 60_000));
  if (typeof cleanup.unref === "function") cleanup.unref();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const ip =
      req.ip ||
      req.headers?.["x-forwarded-for"] ||
      req.socket?.remoteAddress ||
      "unknown";
    const key = keyGenerator
      ? String(keyGenerator(req, ip))
      : `${ip}:${req.clerkUserId || "anon"}`;

    let record = hits.get(key);
    if (!record || record.resetAt <= now) {
      record = { count: 0, resetAt: now + windowMs };
      hits.set(key, record);
    }
    record.count += 1;

    if (record.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
      res.set?.("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        message,
      });
    }
    return next();
  };
}

export const bookingRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many booking attempts. Please wait a few minutes and try again.",
});

export const paymentVerifyRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Too many payment verification attempts. Please try again shortly.",
});
