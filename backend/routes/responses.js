import express from "express";
import {
  createResponse,
  getResponses
} from "../controllers/messageController.js";
import { optionalStaffAuth, requireStaffAuth } from "../middleware/auth.js";

const router = express.Router();

router.post("/", requireStaffAuth, createResponse);
router.get("/", optionalStaffAuth, getResponses);

export default router;
