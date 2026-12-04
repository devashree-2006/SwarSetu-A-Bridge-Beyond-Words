import { getDb } from "../db/index.js";
import {
  STAFF_COOKIE_NAME,
  parseCookies,
  verifyStaffToken
} from "../utils/auth.js";

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookies = parseCookies(req.headers.cookie);
  return cookies[STAFF_COOKIE_NAME] || null;
}

export async function authenticateStaffRequest(req) {
  const token = extractToken(req);
  if (!token) {
    return null;
  }

  const decoded = verifyStaffToken(token);
  if (!decoded) {
    return null;
  }

  const db = getDb();
  const account = await db.queryOne(
    "SELECT id, username, display_name, role, is_active FROM staff_accounts WHERE id = $1",
    [decoded.id]
  );

  if (!account || !Boolean(account.is_active)) {
    return null;
  }

  return {
    id: account.id,
    username: account.username,
    displayName: account.display_name,
    role: account.role
  };
}

export async function requireStaffAuth(req, res, next) {
  try {
    const staff = await authenticateStaffRequest(req);
    if (!staff) {
      return res.status(401).json({
        success: false,
        error: "Staff authentication required"
      });
    }

    req.staff = staff;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function optionalStaffAuth(req, res, next) {
  try {
    req.staff = await authenticateStaffRequest(req);
    return next();
  } catch (err) {
    return next(err);
  }
}
