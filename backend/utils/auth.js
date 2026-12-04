import {
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual
} from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

export const STAFF_COOKIE_NAME = "swarsetu_staff_token";

const DEFAULT_TOKEN_TTL_SECONDS = 8 * 60 * 60; // 8 hours
let devEphemeralSecret = null;

export function getAuthSecret() {
  const configured = (process.env.AUTH_SECRET || "").trim();
  const isProduction = process.env.NODE_ENV === "production";

  if (isProduction) {
    if (configured.length < 32) {
      throw new Error(
        "AUTH_SECRET (minimum 32 characters) is required when NODE_ENV=production."
      );
    }
    return configured;
  }

  if (configured.length >= 16) {
    return configured;
  }

  if (!devEphemeralSecret) {
    devEphemeralSecret = randomBytes(32).toString("hex");
    console.warn(
      "WARNING: AUTH_SECRET is not set. Using an ephemeral development secret (staff sessions will reset on restart)."
    );
  }

  return devEphemeralSecret;
}

export function getTokenTtlSeconds() {
  const parsed = Number(process.env.AUTH_TOKEN_TTL_SECONDS);
  if (Number.isFinite(parsed) && parsed >= 300 && parsed <= 7 * 24 * 3600) {
    return Math.floor(parsed);
  }
  return DEFAULT_TOKEN_TTL_SECONDS;
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scryptAsync(password, salt, 64);
  return `scrypt:${salt}:${Buffer.from(derived).toString("hex")}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") {
    return false;
  }

  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) {
    return false;
  }

  try {
    const expected = Buffer.from(hashHex, "hex");
    const derived = Buffer.from(await scryptAsync(password, salt, expected.length));
    if (derived.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function toBase64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

export function signStaffToken(user) {
  const secret = getAuthSecret();
  const nowSec = Math.floor(Date.now() / 1000);
  const ttlSec = getTokenTtlSeconds();

  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = toBase64Url(
    JSON.stringify({
      sub: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role || "staff",
      iat: nowSec,
      exp: nowSec + ttlSec
    })
  );

  const signingInput = `${header}.${payload}`;
  const signature = createHmac("sha256", secret)
    .update(signingInput)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  return {
    token: `${signingInput}.${signature}`,
    expiresAt: new Date((nowSec + ttlSec) * 1000).toISOString(),
    maxAgeMs: ttlSec * 1000
  };
}

export function verifyStaffToken(token) {
  if (typeof token !== "string" || !token.trim()) {
    return null;
  }

  const parts = token.trim().split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [header, payload, signature] = parts;
  const secret = getAuthSecret();
  const signingInput = `${header}.${payload}`;

  const expectedSig = createHmac("sha256", secret)
    .update(signingInput)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);

  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(fromBase64Url(payload));
    const nowSec = Math.floor(Date.now() / 1000);

    if (!decoded.sub || !decoded.exp || decoded.exp <= nowSec) {
      return null;
    }

    return {
      id: decoded.sub,
      username: decoded.username,
      displayName: decoded.displayName,
      role: decoded.role || "staff"
    };
  } catch {
    return null;
  }
}

export function hashSessionToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

export function generateSessionToken() {
  return randomBytes(24).toString("hex");
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== "string" || !cookieHeader) {
    return cookies;
  }

  for (const pair of cookieHeader.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }

  return cookies;
}
