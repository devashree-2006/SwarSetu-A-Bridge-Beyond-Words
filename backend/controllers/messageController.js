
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
    !language.trim() ||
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
    language: language.trim(),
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
  const trimmedSessionId =
    typeof sessionId === "string" ? sessionId.trim() : "";
  const trimmedStatus =
    typeof status === "string" ? status.trim() : "";

  let result = [...messages];

  if (trimmedSessionId) {
    result = result.filter(item => item.sessionId === trimmedSessionId);
  }

  if (trimmedStatus) {
    result = result.filter(item => item.status === trimmedStatus);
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
    typeof language !== "string" ||
    !language.trim()
  ) {
    return res.status(400).json({
      success: false,
      error: "sessionId, message and language are required"
    });
  }

  const trimmedSessionId = sessionId.trim();
  const trimmedMessageId =
    typeof messageId === "string" ? messageId.trim() : "";

  const patientMessage = trimmedMessageId
    ? messages.find(item => item.id === trimmedMessageId)
    : messages.find(
        item =>
          item.sessionId === trimmedSessionId &&
          item.status !== "completed"
      );

  if (
    !patientMessage ||
    patientMessage.sessionId !== trimmedSessionId
  ) {
    return res.status(404).json({
      success: false,
      error: "Matching patient request not found"
    });
  }

  const newResponse = {
    id: randomUUID(),
    messageId: patientMessage.id,
    sessionId: trimmedSessionId,
    message: message.trim(),
    language: language.trim(),
    createdAt: new Date().toISOString()
  };

  responses.push(newResponse);

  patientMessage.responseId = newResponse.id;
  patientMessage.status = "awaiting_confirmation";
  patientMessage.confirmation = null;
  delete patientMessage.confirmedAt;

  res.status(201).json({
    success: true,
    data: newResponse
  });
};

// Patient retrieves staff responses
export const getResponses = (req, res) => {
  const { sessionId } = req.query;
  const trimmedSessionId =
    typeof sessionId === "string" ? sessionId.trim() : "";

  if (!trimmedSessionId) {
    return res.status(400).json({
      success: false,
      error: "sessionId is required"
    });
  }

  const result = responses.filter(
    item => item.sessionId === trimmedSessionId
  );

  res.json({
    success: true,
    count: result.length,
    data: result
  });
};
