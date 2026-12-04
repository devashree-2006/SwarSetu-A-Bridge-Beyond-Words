export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  maxRequests = 10,
  message = "Too many requests. Please try again later.",
  keyGenerator
} = {}) {
  const hits = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, Math.min(windowMs, 5 * 60 * 1000));

  if (typeof cleanupInterval.unref === "function") {
    cleanupInterval.unref();
  }

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    const rawKey = keyGenerator
      ? keyGenerator(req)
      : req.ip || req.socket?.remoteAddress || "unknown";
    const key = String(rawKey);

    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((entry.resetAt - now) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        error: message,
        retryAfterSeconds
      });
    }

    return next();
  };
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10,
  message: "Too many login attempts. Please wait 15 minutes and try again.",
  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const username =
      typeof req.body?.username === "string"
        ? req.body.username.trim().toLowerCase()
        : "";
    return `${ip}:${username}`;
  }
});

export const patientRequestRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: Number(process.env.PATIENT_RATE_LIMIT_MAX) || 60,
  message: "Too many requests submitted too quickly. Please wait a moment."
});
