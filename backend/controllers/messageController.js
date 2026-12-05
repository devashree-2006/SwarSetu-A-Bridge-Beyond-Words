import { randomUUID, timingSafeEqual } from "node:crypto";
import { getDb } from "../db/index.js";
import { generateSessionToken, hashSessionToken } from "../utils/auth.js";

const ALLOWED_LANGUAGES = ["en", "hi", "kn"];
const ALLOWED_CONFIRMATIONS = ["understood", "repeat", "help", "clarification"];
const ALLOWED_PRIORITIES = ["normal", "urgent"];
const ALLOWED_CATEGORIES = [
  "water",
  "food",
  "doctor",
  "medicine",
  "pain",
  "bathroom",
  "blanket",
  "help",
  "emergency",
  "custom"
];
const STAFF_UPDATABLE_STATUSES = [
  "received",
  "in_progress",
  "completed",
  "further_assistance"
];

function parseAccessibilityMode(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function toIsoString(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function mapRequestRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    sessionId: row.session_id,
    parentRequestId: row.parent_request_id || null,
    message: row.message,
    category: row.category || "custom",
    priority: row.priority || "normal",
    language: row.language || "en",
    accessibilityMode: parseAccessibilityMode(row.accessibility_mode),
    status: row.status,
    confirmation: row.confirmation || null,
    needsClarification: Boolean(row.needs_clarification),
    clarificationNote: row.clarification_note || null,
    responseId: row.response_id || null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    confirmedAt: toIsoString(row.confirmed_at)
  };
}

function mapResponseRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    messageId: row.message_id,
    sessionId: row.session_id,
    staffId: row.staff_id || null,
    message: row.message,
    language: row.language || "en",
    needsClarification: Boolean(row.needs_clarification),
    clarificationNote: row.clarification_note || null,
    clarificationRequestedAt: toIsoString(row.clarification_requested_at),
    inReplyToResponseId: row.in_reply_to_response_id || null,
    clarificationResolved: Boolean(row.clarification_resolved),
    createdAt: toIsoString(row.created_at)
  };
}

async function attachThreadMetadata(db, mappedRows) {
  if (!Array.isArray(mappedRows) || mappedRows.length === 0) return mappedRows;

  const byId = new Map(mappedRows.map((item) => [item.id, item]));
  const followUpCounts = new Map();

  for (const item of mappedRows) {
    if (item.parentRequestId) {
      followUpCounts.set(
        item.parentRequestId,
        (followUpCounts.get(item.parentRequestId) || 0) + 1
      );
      if (!byId.has(item.parentRequestId)) {
        const parentRow = await db.queryOne(
          "SELECT * FROM patient_requests WHERE id = $1",
          [item.parentRequestId]
        );
        if (parentRow) {
          byId.set(parentRow.id, mapRequestRow(parentRow));
        }
      }
    }
  }

  return mappedRows.map((item) => {
    const parent = item.parentRequestId ? byId.get(item.parentRequestId) : null;
    return {
      ...item,
      parentMessage: parent ? parent.message : null,
      parentCreatedAt: parent ? parent.createdAt : null,
      followUpCount: followUpCounts.get(item.id) || 0
    };
  });
}

function mapHistoryRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    messageId: row.message_id,
    status: row.status,
    actorType: row.actor_type,
    actorId: row.actor_id || null,
    note: row.note || null,
    createdAt: toIsoString(row.created_at)
  };
}

function verifyTokenAgainstHash(providedToken, storedHash) {
  if (typeof providedToken !== "string" || !providedToken.trim() || !storedHash) {
    return false;
  }
  const actualHash = Buffer.from(hashSessionToken(providedToken.trim()), "hex");
  const expectedHash = Buffer.from(storedHash, "hex");
  if (actualHash.length !== expectedHash.length) {
    return false;
  }
  return timingSafeEqual(actualHash, expectedHash);
}

async function recordStatusHistory(db, { messageId, status, actorType, actorId = null, note = null }) {
  await db.execute(
    `INSERT INTO request_status_history (id, message_id, status, actor_type, actor_id, note, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [randomUUID(), messageId, status, actorType, actorId, note, new Date().toISOString()]
  );
}

// Patient creates a request (public endpoint, binds to per-session secret token)
export const createMessage = async (req, res, next) => {
  try {
    const {
      sessionId,
      message,
      language = "en",
      accessibilityMode = [],
      category = "custom",
      priority,
      clientRequestKey,
      parentRequestId
    } = req.body || {};

    if (
      typeof sessionId !== "string" ||
      !sessionId.trim() ||
      sessionId.trim().length > 100 ||
      typeof message !== "string" ||
      !message.trim() ||
      message.trim().length > 1000
    ) {
      return res.status(400).json({
        success: false,
        error: "Valid sessionId and message (1–1000 characters) are required"
      });
    }

    const trimmedSessionId = sessionId.trim();
    const trimmedMessage = message.trim();

    if (
      typeof language !== "string" ||
      !ALLOWED_LANGUAGES.includes(language.trim())
    ) {
      return res.status(400).json({
        success: false,
        error: "Language must be one of: en, hi, kn"
      });
    }

    if (
      !Array.isArray(accessibilityMode) ||
      accessibilityMode.length > 15 ||
      !accessibilityMode.every(
        (mode) => typeof mode === "string" && mode.trim().length > 0 && mode.length <= 60
      )
    ) {
      return res.status(400).json({
        success: false,
        error: "Invalid accessibilityMode"
      });
    }

    const trimmedLang = language.trim();
    const normalizedCategory =
      typeof category === "string" && ALLOWED_CATEGORIES.includes(category.trim())
        ? category.trim()
        : "custom";

    const normalizedPriority =
      normalizedCategory === "emergency" ||
      (typeof priority === "string" && ALLOWED_PRIORITIES.includes(priority.trim()) && priority.trim() === "urgent")
        ? "urgent"
        : "normal";

    const normalizedClientKey =
      typeof clientRequestKey === "string" && clientRequestKey.trim()
        ? clientRequestKey.trim().slice(0, 100)
        : null;

    let normalizedParentRequestId = null;
    if (parentRequestId !== undefined && parentRequestId !== null && parentRequestId !== "") {
      if (typeof parentRequestId !== "string" || !parentRequestId.trim() || parentRequestId.trim().length > 100) {
        return res.status(400).json({
          success: false,
          error: "Invalid parentRequestId"
        });
      }
      normalizedParentRequestId = parentRequestId.trim();
    }

    const db = getDb();
    const now = new Date().toISOString();
    const providedSessionToken = req.headers["x-session-token"];

    const existingSession = await db.queryOne(
      "SELECT session_id, session_token_hash FROM patient_sessions WHERE session_id = $1",
      [trimmedSessionId]
    );

    let issuedSessionToken = null;

    if (existingSession) {
      if (!verifyTokenAgainstHash(providedSessionToken, existingSession.session_token_hash)) {
        return res.status(403).json({
          success: false,
          error: "Invalid session token for existing patient session"
        });
      }
      await db.execute(
        "UPDATE patient_sessions SET last_seen_at = $1, preferred_language = $2 WHERE session_id = $3",
        [now, trimmedLang, trimmedSessionId]
      );
    } else {
      issuedSessionToken = generateSessionToken();
      await db.execute(
        `INSERT INTO patient_sessions (session_id, session_token_hash, preferred_language, created_at, last_seen_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [trimmedSessionId, hashSessionToken(issuedSessionToken), trimmedLang, now, now]
      );
    }

    let verifiedParentRow = null;
    if (normalizedParentRequestId) {
      verifiedParentRow = await db.queryOne(
        "SELECT * FROM patient_requests WHERE id = $1",
        [normalizedParentRequestId]
      );
      if (!verifiedParentRow || verifiedParentRow.session_id !== trimmedSessionId) {
        return res.status(404).json({
          success: false,
          error: "Original request for follow-up was not found in this patient session"
        });
      }
    }

    // Idempotency guard against accidental duplicate clicks
    if (normalizedClientKey) {
      const duplicate = await db.queryOne(
        "SELECT * FROM patient_requests WHERE session_id = $1 AND client_request_key = $2",
        [trimmedSessionId, normalizedClientKey]
      );
      if (duplicate) {
        const mapped = mapRequestRow(duplicate);
        return res.status(200).json({
          success: true,
          duplicate: true,
          ...(issuedSessionToken ? { sessionToken: issuedSessionToken } : {}),
          data: {
            ...mapped,
            ...(issuedSessionToken ? { sessionToken: issuedSessionToken } : {})
          }
        });
      }
    }

    const requestId = randomUUID();
    const cleanedModes = accessibilityMode.map((m) => m.trim());

    try {
      await db.execute(
        `INSERT INTO patient_requests
          (id, session_id, parent_request_id, message, category, priority, language, accessibility_mode, status, confirmation, response_id, client_request_key, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          requestId,
          trimmedSessionId,
          normalizedParentRequestId,
          trimmedMessage,
          normalizedCategory,
          normalizedPriority,
          trimmedLang,
          JSON.stringify(cleanedModes),
          "submitted",
          null,
          null,
          normalizedClientKey,
          now,
          now
        ]
      );
    } catch (insertErr) {
      const isUniqueViolation =
        insertErr?.code === "23505" ||
        /UNIQUE constraint/i.test(String(insertErr?.message || ""));
      if (normalizedClientKey && isUniqueViolation) {
        const duplicate = await db.queryOne(
          "SELECT * FROM patient_requests WHERE session_id = $1 AND client_request_key = $2",
          [trimmedSessionId, normalizedClientKey]
        );
        if (duplicate) {
          const mapped = mapRequestRow(duplicate);
          return res.status(200).json({
            success: true,
            duplicate: true,
            ...(issuedSessionToken ? { sessionToken: issuedSessionToken } : {}),
            data: {
              ...mapped,
              ...(issuedSessionToken ? { sessionToken: issuedSessionToken } : {})
            }
          });
        }
      }
      throw insertErr;
    }

    await recordStatusHistory(db, {
      messageId: requestId,
      status: "submitted",
      actorType: "patient",
      actorId: trimmedSessionId,
      note: normalizedParentRequestId
        ? `Follow-up request linked to ${normalizedParentRequestId}`
        : null
    });

    if (verifiedParentRow) {
      const parentNextStatus =
        verifiedParentRow.status === "completed" ? "completed" : "further_assistance";
      if (verifiedParentRow.status !== "completed" && verifiedParentRow.status !== "further_assistance") {
        await db.execute(
          "UPDATE patient_requests SET confirmation = 'help', status = 'further_assistance', updated_at = $1 WHERE id = $2",
          [now, verifiedParentRow.id]
        );
      } else {
        await db.execute(
          "UPDATE patient_requests SET updated_at = $1 WHERE id = $2",
          [now, verifiedParentRow.id]
        );
      }
      await recordStatusHistory(db, {
        messageId: verifiedParentRow.id,
        status: parentNextStatus,
        actorType: "patient",
        actorId: trimmedSessionId,
        note: `Follow-up request submitted: ${trimmedMessage.slice(0, 140)}`
      });
    }

    const createdRow = await db.queryOne(
      "SELECT * FROM patient_requests WHERE id = $1",
      [requestId]
    );
    const created = mapRequestRow(createdRow);
    if (verifiedParentRow) {
      created.parentMessage = verifiedParentRow.message;
      created.parentCreatedAt = toIsoString(verifiedParentRow.created_at);
    }

    return res.status(201).json({
      success: true,
      ...(issuedSessionToken ? { sessionToken: issuedSessionToken } : {}),
      data: {
        ...created,
        ...(issuedSessionToken ? { sessionToken: issuedSessionToken } : {})
      }
    });
  } catch (err) {
    return next(err);
  }
};

// Patient tracks requests in their own session (protected by X-Session-Token or staff auth)
export const getSessionMessages = async (req, res, next) => {
  try {
    const trimmedSessionId =
      typeof req.params.sessionId === "string" ? req.params.sessionId.trim() : "";

    if (!trimmedSessionId) {
      return res.status(400).json({
        success: false,
        error: "sessionId is required"
      });
    }

    const db = getDb();

    if (!req.staff) {
      const sessionRow = await db.queryOne(
        "SELECT session_token_hash FROM patient_sessions WHERE session_id = $1",
        [trimmedSessionId]
      );
      const token = req.headers["x-session-token"];
      if (!sessionRow || !verifyTokenAgainstHash(token, sessionRow.session_token_hash)) {
        return res.status(401).json({
          success: false,
          error: "Valid patient session token is required"
        });
      }
    }

    const rows = await db.query(
      "SELECT * FROM patient_requests WHERE session_id = $1 ORDER BY created_at DESC",
      [trimmedSessionId]
    );

    const data = await attachThreadMetadata(db, rows.map(mapRequestRow));
    return res.json({
      success: true,
      count: data.length,
      data
    });
  } catch (err) {
    return next(err);
  }
};

// Staff retrieves all patient requests with filtering, search, and sorting (protected)
export const getMessages = async (req, res, next) => {
  try {
    const { sessionId, status, priority, search, sort = "newest" } = req.query;
    const db = getDb();

    const conditions = [];
    const params = [];

    if (typeof sessionId === "string" && sessionId.trim()) {
      params.push(sessionId.trim());
      conditions.push(`session_id = $${params.length}`);
    }

    if (typeof status === "string" && status.trim() && status.trim() !== "all") {
      params.push(status.trim());
      conditions.push(`status = $${params.length}`);
    }

    if (typeof priority === "string" && priority.trim() && priority.trim() !== "all") {
      params.push(priority.trim());
      conditions.push(`priority = $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    let orderBy = "ORDER BY created_at DESC";
    if (sort === "oldest") {
      orderBy = "ORDER BY created_at ASC";
    } else if (sort === "urgent_first") {
      orderBy =
        "ORDER BY CASE WHEN priority = 'urgent' AND status != 'completed' THEN 0 ELSE 1 END ASC, created_at DESC";
    }

    const rows = await db.query(
      `SELECT * FROM patient_requests ${whereClause} ${orderBy}`,
      params
    );

    let data = await attachThreadMetadata(db, rows.map(mapRequestRow));

    if (typeof search === "string" && search.trim()) {
      const needle = search.trim().toLowerCase();
      data = data.filter(
        (item) =>
          item.message.toLowerCase().includes(needle) ||
          item.sessionId.toLowerCase().includes(needle) ||
          item.category.toLowerCase().includes(needle) ||
          (item.parentMessage || "").toLowerCase().includes(needle) ||
          (item.clarificationNote || "").toLowerCase().includes(needle)
      );
    }

    return res.json({
      success: true,
      count: data.length,
      data
    });
  } catch (err) {
    return next(err);
  }
};

// Staff retrieves single request details including responses and status history (protected)
export const getMessageById = async (req, res, next) => {
  try {
    const messageId =
      typeof req.params.messageId === "string" ? req.params.messageId.trim() : "";

    if (!messageId) {
      return res.status(400).json({
        success: false,
        error: "messageId is required"
      });
    }

    const db = getDb();
    const row = await db.queryOne(
      "SELECT * FROM patient_requests WHERE id = $1",
      [messageId]
    );

    if (!row) {
      return res.status(404).json({
        success: false,
        error: "Patient request not found"
      });
    }

    const responseRows = await db.query(
      "SELECT * FROM staff_responses WHERE message_id = $1 ORDER BY created_at ASC",
      [messageId]
    );
    const historyRows = await db.query(
      "SELECT * FROM request_status_history WHERE message_id = $1 ORDER BY created_at ASC",
      [messageId]
    );

    let parentRequest = null;
    if (row.parent_request_id) {
      const parentRow = await db.queryOne(
        "SELECT * FROM patient_requests WHERE id = $1",
        [row.parent_request_id]
      );
      if (parentRow) {
        const parentResponses = await db.query(
          "SELECT * FROM staff_responses WHERE message_id = $1 ORDER BY created_at ASC",
          [parentRow.id]
        );
        parentRequest = {
          ...mapRequestRow(parentRow),
          responses: parentResponses.map(mapResponseRow)
        };
      }
    }

    const followUpRows = await db.query(
      "SELECT * FROM patient_requests WHERE parent_request_id = $1 ORDER BY created_at ASC",
      [messageId]
    );

    return res.json({
      success: true,
      data: {
        ...mapRequestRow(row),
        parentMessage: parentRequest ? parentRequest.message : null,
        parentRequest,
        followUpRequests: followUpRows.map(mapRequestRow),
        responses: responseRows.map(mapResponseRow),
        history: historyRows.map(mapHistoryRow)
      }
    });
  } catch (err) {
    return next(err);
  }
};

// Staff updates request lifecycle status (protected)
export const updateMessageStatus = async (req, res, next) => {
  try {
    const messageId =
      typeof req.params.messageId === "string" ? req.params.messageId.trim() : "";
    const status =
      typeof req.body?.status === "string" ? req.body.status.trim() : "";
    const note =
      typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 300) : null;

    if (!STAFF_UPDATABLE_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Status must be one of: ${STAFF_UPDATABLE_STATUSES.join(", ")}`
      });
    }

    const db = getDb();
    const existing = await db.queryOne(
      "SELECT * FROM patient_requests WHERE id = $1",
      [messageId]
    );

    if (!existing) {
      return res.status(404).json({
        success: false,
        error: "Patient request not found"
      });
    }

    const now = new Date().toISOString();
    await db.execute(
      "UPDATE patient_requests SET status = $1, updated_at = $2 WHERE id = $3",
      [status, now, messageId]
    );

    await recordStatusHistory(db, {
      messageId,
      status,
      actorType: "staff",
      actorId: req.staff?.id || null,
      note
    });

    const updated = await db.queryOne(
      "SELECT * FROM patient_requests WHERE id = $1",
      [messageId]
    );

    return res.json({
      success: true,
      data: mapRequestRow(updated)
    });
  } catch (err) {
    return next(err);
  }
};

// Patient confirms staff response (requires matching patient X-Session-Token)
export const confirmMessage = async (req, res, next) => {
  try {
    const messageId =
      typeof req.params.messageId === "string" ? req.params.messageId.trim() : "";
    const { status, responseId, note } = req.body || {};

    if (!ALLOWED_CONFIRMATIONS.includes(status)) {
      return res.status(400).json({
        success: false,
        error: "Status must be understood, repeat, help, or clarification"
      });
    }

    const trimmedNote =
      typeof note === "string" && note.trim() ? note.trim().slice(0, 500) : null;
    const requestedResponseId =
      typeof responseId === "string" && responseId.trim()
        ? responseId.trim().slice(0, 100)
        : null;

    const db = getDb();
    const messageRow = await db.queryOne(
      "SELECT * FROM patient_requests WHERE id = $1",
      [messageId]
    );

    if (!messageRow) {
      return res.status(404).json({
        success: false,
        error: "Patient request not found"
      });
    }

    const sessionRow = await db.queryOne(
      "SELECT session_token_hash FROM patient_sessions WHERE session_id = $1",
      [messageRow.session_id]
    );

    const token = req.headers["x-session-token"];
    if (!sessionRow || !verifyTokenAgainstHash(token, sessionRow.session_token_hash)) {
      return res.status(401).json({
        success: false,
        error: "Valid patient session token is required"
      });
    }

    if (!messageRow.response_id) {
      return res.status(409).json({
        success: false,
        error: "No staff response has been sent yet"
      });
    }

    if (messageRow.status === "completed") {
      return res.status(409).json({
        success: false,
        error: "This request has already been marked as completed"
      });
    }

    const targetResponseId = requestedResponseId || messageRow.response_id;
    if (requestedResponseId) {
      const targetResp = await db.queryOne(
        "SELECT id FROM staff_responses WHERE id = $1 AND message_id = $2",
        [requestedResponseId, messageId]
      );
      if (!targetResp) {
        return res.status(404).json({
          success: false,
          error: "Matching staff response not found for this request"
        });
      }
    }

    const nextStatus =
      status === "understood"
        ? "completed"
        : status === "clarification"
          ? "clarification_needed"
          : status === "repeat"
            ? "repeat_requested"
            : "further_assistance";

    const needsClarification = status === "clarification" || status === "repeat";
    const now = new Date().toISOString();

    await db.execute(
      `UPDATE patient_requests
       SET confirmation = $1, status = $2, needs_clarification = $3, clarification_note = $4, confirmed_at = $5, updated_at = $6
       WHERE id = $7`,
      [
        status,
        nextStatus,
        needsClarification,
        needsClarification ? trimmedNote : null,
        now,
        now,
        messageId
      ]
    );

    if (needsClarification && targetResponseId) {
      await db.execute(
        `UPDATE staff_responses
         SET needs_clarification = $1, clarification_note = $2, clarification_requested_at = $3, clarification_resolved = $4
         WHERE id = $5`,
        [true, trimmedNote, now, false, targetResponseId]
      );
    } else if (status === "understood") {
      await db.execute(
        `UPDATE staff_responses
         SET clarification_resolved = $1
         WHERE message_id = $2 AND needs_clarification = $3`,
        [true, messageId, true]
      );
    }

    await recordStatusHistory(db, {
      messageId,
      status: nextStatus,
      actorType: "patient",
      actorId: messageRow.session_id,
      note: trimmedNote
        ? `Patient ${status}: ${trimmedNote}`
        : `Patient confirmation: ${status}`
    });

    const updated = await db.queryOne(
      "SELECT * FROM patient_requests WHERE id = $1",
      [messageId]
    );

    return res.json({
      success: true,
      data: mapRequestRow(updated)
    });
  } catch (err) {
    return next(err);
  }
};

// Staff sends response (protected)
export const createResponse = async (req, res, next) => {
  try {
    const {
      sessionId,
      messageId,
      message,
      language = "en",
      inReplyToResponseId
    } = req.body || {};

    if (
      typeof sessionId !== "string" ||
      !sessionId.trim() ||
      typeof message !== "string" ||
      !message.trim() ||
      message.trim().length > 1000 ||
      typeof language !== "string" ||
      !ALLOWED_LANGUAGES.includes(language.trim())
    ) {
      return res.status(400).json({
        success: false,
        error: "Valid sessionId, message (1–1000 chars), and language (en, hi, kn) are required"
      });
    }

    const trimmedSessionId = sessionId.trim();
    const trimmedMessageId =
      typeof messageId === "string" ? messageId.trim() : "";
    const trimmedMessage = message.trim();
    const trimmedLanguage = language.trim();

    const db = getDb();

    const patientRow = trimmedMessageId
      ? await db.queryOne("SELECT * FROM patient_requests WHERE id = $1", [trimmedMessageId])
      : await db.queryOne(
          "SELECT * FROM patient_requests WHERE session_id = $1 AND status != 'completed' ORDER BY created_at DESC LIMIT 1",
          [trimmedSessionId]
        );

    if (!patientRow || patientRow.session_id !== trimmedSessionId) {
      return res.status(404).json({
        success: false,
        error: "Matching patient request not found"
      });
    }

    const responseId = randomUUID();
    const now = new Date().toISOString();

    let resolvedReplyToId =
      typeof inReplyToResponseId === "string" && inReplyToResponseId.trim()
        ? inReplyToResponseId.trim().slice(0, 100)
        : null;

    if (!resolvedReplyToId) {
      const flaggedResp = await db.queryOne(
        "SELECT id FROM staff_responses WHERE message_id = $1 AND needs_clarification = $2 AND clarification_resolved = $3 ORDER BY created_at DESC LIMIT 1",
        [patientRow.id, true, false]
      );
      if (flaggedResp) {
        resolvedReplyToId = flaggedResp.id;
      }
    }

    await db.execute(
      `INSERT INTO staff_responses (id, message_id, session_id, staff_id, message, language, in_reply_to_response_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        responseId,
        patientRow.id,
        trimmedSessionId,
        req.staff?.id || null,
        trimmedMessage,
        trimmedLanguage,
        resolvedReplyToId,
        now
      ]
    );

    await db.execute(
      `UPDATE staff_responses
       SET clarification_resolved = $1
       WHERE message_id = $2 AND needs_clarification = $3 AND clarification_resolved = $4`,
      [true, patientRow.id, true, false]
    );

    await db.execute(
      `UPDATE patient_requests
       SET response_id = $1, status = 'staff_responded', confirmation = NULL, needs_clarification = $2, clarification_note = NULL, confirmed_at = NULL, updated_at = $3
       WHERE id = $4`,
      [responseId, false, now, patientRow.id]
    );

    await recordStatusHistory(db, {
      messageId: patientRow.id,
      status: "staff_responded",
      actorType: "staff",
      actorId: req.staff?.id || null,
      note: resolvedReplyToId ? "Clarification response sent to patient" : null
    });

    const createdRow = await db.queryOne(
      "SELECT * FROM staff_responses WHERE id = $1",
      [responseId]
    );

    return res.status(201).json({
      success: true,
      data: mapResponseRow(createdRow)
    });
  } catch (err) {
    return next(err);
  }
};

// Retrieve staff responses for a session (requires valid patient X-Session-Token OR staff auth)
export const getResponses = async (req, res, next) => {
  try {
    const trimmedSessionId =
      typeof req.query.sessionId === "string" ? req.query.sessionId.trim() : "";

    if (!trimmedSessionId) {
      return res.status(400).json({
        success: false,
        error: "sessionId is required"
      });
    }

    const db = getDb();

    if (!req.staff) {
      const sessionRow = await db.queryOne(
        "SELECT session_token_hash FROM patient_sessions WHERE session_id = $1",
        [trimmedSessionId]
      );
      const token = req.headers["x-session-token"];
      if (!sessionRow || !verifyTokenAgainstHash(token, sessionRow.session_token_hash)) {
        return res.status(401).json({
          success: false,
          error: "Valid patient session token or staff authentication is required"
        });
      }
    }

    const rows = await db.query(
      "SELECT * FROM staff_responses WHERE session_id = $1 ORDER BY created_at ASC",
      [trimmedSessionId]
    );

    const result = rows.map(mapResponseRow);
    return res.json({
      success: true,
      count: result.length,
      data: result
    });
  } catch (err) {
    return next(err);
  }
};
