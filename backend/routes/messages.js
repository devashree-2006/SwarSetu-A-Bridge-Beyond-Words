import express from "express";
import {
  createMessage,
  getMessages,
  getMessageById,
  getSessionMessages,
  updateMessageStatus,
  confirmMessage
} from "../controllers/messageController.js";
import { optionalStaffAuth, requireStaffAuth } from "../middleware/auth.js";
import { patientRequestRateLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

// Patient endpoints (public submission / session-token-protected tracking & confirmation)
router.post("/", patientRequestRateLimiter, createMessage);
router.get("/session/:sessionId", optionalStaffAuth, getSessionMessages);
router.post("/:messageId/confirmation", confirmMessage);

// Protected staff endpoints
router.get("/", requireStaffAuth, getMessages);
router.get("/:messageId", requireStaffAuth, getMessageById);
router.patch("/:messageId/status", requireStaffAuth, updateMessageStatus);

export default router;
