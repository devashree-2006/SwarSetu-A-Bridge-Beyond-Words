
import express from "express";

import {
  createMessage,
  getMessages,
  confirmMessage
} from "../controllers/messageController.js";

const router = express.Router();

router.post("/", createMessage);
router.get("/", getMessages);
router.post("/:messageId/confirmation", confirmMessage);

export default router;
