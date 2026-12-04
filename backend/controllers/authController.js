import { getDb } from "../db/index.js";
import {
  STAFF_COOKIE_NAME,
  signStaffToken,
  verifyPassword
} from "../utils/auth.js";

function buildCookieOptions(maxAgeMs) {
  const isProduction = process.env.NODE_ENV === "production";
  const sameSite = isProduction ? "none" : "lax";

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite,
    path: "/",
    maxAge: maxAgeMs
  };
}

export async function loginStaff(req, res, next) {
  try {
    const username =
      typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: "Username and password are required"
      });
    }

    if (username.length > 100 || password.length > 200) {
      return res.status(400).json({
        success: false,
        error: "Invalid credentials format"
      });
    }

    const db = getDb();
    const account = await db.queryOne(
      "SELECT id, username, display_name, role, password_hash, is_active FROM staff_accounts WHERE username = $1",
      [username]
    );

    if (!account || !Boolean(account.is_active)) {
      return res.status(401).json({
        success: false,
        error: "Invalid username or password"
      });
    }

    const valid = await verifyPassword(password, account.password_hash);
    if (!valid) {
      return res.status(401).json({
        success: false,
        error: "Invalid username or password"
      });
    }

    const user = {
      id: account.id,
      username: account.username,
      displayName: account.display_name,
      role: account.role
    };

    const { token, expiresAt, maxAgeMs } = signStaffToken(user);

    res.cookie(STAFF_COOKIE_NAME, token, buildCookieOptions(maxAgeMs));

    return res.json({
      success: true,
      data: {
        token,
        expiresAt,
        user
      }
    });
  } catch (err) {
    return next(err);
  }
}

export function logoutStaff(req, res) {
  const isProduction = process.env.NODE_ENV === "production";

  res.clearCookie(STAFF_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/"
  });

  return res.json({
    success: true,
    message: "Logged out successfully"
  });
}

export function getCurrentStaff(req, res) {
  return res.json({
    success: true,
    data: {
      user: req.staff
    }
  });
}
