
import { randomUUID } from "node:crypto";

const messages = [];
const responses = [];

const ALLOWED_STATUSES = ["understood", "repeat", "help"];

// Patient creates a request
export const createMessage = (req, res) => {
  const {
    sessionId,
    message,
    language = "en",
    accessibilityMode = []
  } = req.body;

  if (
    typeof sessionId !== "string" ||
    !sessionId.trim() ||
    typeof message !== "string" ||
    !message.trim()
  ) {
    return res.status(400).json({
      success: false,
      error: "sessionId and message are required"
    });
  }

  if (
    typeof language !== "string" ||
    !Array.isArray(accessibilityMode) ||
    !accessibilityMode.every(mode => typeof mode === "string")
  ) {
    return res.status(400).json({
      success: false,
      error: "Invalid language or accessibilityMode"
    });
  }

  const newMessage = {
    id: randomUUID(),
    sessionId: sessionId.trim(),
    message: message.trim(),
    language,
    accessibilityMode,
    status: "pending",
    confirmation: null,
    createdAt: new Date().toISOString()
  };

  messages.push(newMessage);

  res.status(201).json({
    success: true,
    data: newMessage
  });
};

// Staff retrieves patient requests
export const getMessages = (req, res) => {
  const { sessionId, status } = req.query;

  let result = [...messages];

  if (sessionId) {
    result = result.filter(item => item.sessionId === sessionId);
  }

  if (status) {
    result = result.filter(item => item.status === status);
  }

  res.json({
    success: true,
    count: result.length,
    data: result
  });
};

// Patient confirms staff response
export const confirmMessage = (req, res) => {
  const { messageId } = req.params;
  const { status } = req.body;

  if (!ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({
      success: false,
      error: "Status must be understood, repeat, or help"
    });
  }

  const message = messages.find(item => item.id === messageId);

  if (!message) {
    return res.status(404).json({
      success: false,
      error: "Patient request not found"
    });
  }

  if (!message.responseId) {
    return res.status(409).json({
      success: false,
      error: "No staff response has been sent yet"
    });
  }

  message.confirmation = status;
  message.status =
    status === "understood"
      ? "completed"
      : status === "repeat"
        ? "repeat_requested"
        : "help_requested";

  message.confirmedAt = new Date().toISOString();

  res.json({
    success: true,
    data: message
  });
};

// Staff sends response
export const createResponse = (req, res) => {
  const {
    sessionId,
    messageId,
    message,
    language = "en"
  } = req.body;

  if (
    typeof sessionId !== "string" ||
    !sessionId.trim() ||
    typeof message !== "string" ||
    !message.trim() ||
    typeof language !== "string"
  ) {
    return res.status(400).json({
      success: false,
      error: "sessionId, message and language are required"
    });
  }

  const patientMessage = messageId
    ? messages.find(item => item.id === messageId)
    : messages.find(
        item =>
          item.sessionId === sessionId &&
          item.status !== "completed"
      );

  if (
    !patientMessage ||
    patientMessage.sessionId !== sessionId
  ) {
    return res.status(404).json({
      success: false,
      error: "Matching patient request not found"
    });
  }

  const newResponse = {
    id: randomUUID(),
    messageId: patientMessage.id,
    sessionId: sessionId.trim(),
    message: message.trim(),
    language,
    createdAt: new Date().toISOString()
  };

  responses.push(newResponse);

  patientMessage.responseId = newResponse.id;
  patientMessage.status = "awaiting_confirmation";

  res.status(201).json({
    success: true,
    data: newResponse
  });
};

// Patient retrieves staff responses
export const getResponses = (req, res) => {
  const { sessionId } = req.query;

  if (!sessionId) {
    return res.status(400).json({
      success: false,
      error: "sessionId is required"
    });
  }

  const result = responses.filter(
    item => item.sessionId === sessionId
  );

  res.json({
    success: true,
    count: result.length,
    data: result
  });
};
