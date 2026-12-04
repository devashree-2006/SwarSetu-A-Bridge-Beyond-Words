import express from "express";
import {
  getCurrentStaff,
  loginStaff,
  logoutStaff
} from "../controllers/authController.js";
import { requireStaffAuth } from "../middleware/auth.js";
import { loginRateLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

router.post("/login", loginRateLimiter, loginStaff);
router.post("/logout", logoutStaff);
router.get("/me", requireStaffAuth, getCurrentStaff);

export default router;
