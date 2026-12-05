-- SwarSetu PostgreSQL Schema
-- Automatically applied on startup by backend/db/index.js

CREATE TABLE IF NOT EXISTS staff_accounts (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patient_sessions (
  session_id TEXT PRIMARY KEY,
  session_token_hash TEXT NOT NULL,
  preferred_language TEXT NOT NULL DEFAULT 'en',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patient_requests (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES patient_sessions(session_id) ON DELETE CASCADE,
  parent_request_id TEXT REFERENCES patient_requests(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'custom',
  priority TEXT NOT NULL DEFAULT 'normal',
  language TEXT NOT NULL DEFAULT 'en',
  accessibility_mode TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'submitted',
  confirmation TEXT,
  needs_clarification BOOLEAN NOT NULL DEFAULT FALSE,
  clarification_note TEXT,
  response_id TEXT,
  client_request_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS staff_responses (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES patient_requests(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES patient_sessions(session_id) ON DELETE CASCADE,
  staff_id TEXT REFERENCES staff_accounts(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  needs_clarification BOOLEAN NOT NULL DEFAULT FALSE,
  clarification_note TEXT,
  clarification_requested_at TIMESTAMPTZ,
  in_reply_to_response_id TEXT,
  clarification_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS request_status_history (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES patient_requests(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_requests_session_id ON patient_requests(session_id);
CREATE INDEX IF NOT EXISTS idx_requests_parent_id ON patient_requests(parent_request_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON patient_requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_priority ON patient_requests(priority);
CREATE INDEX IF NOT EXISTS idx_requests_created_at ON patient_requests(created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_requests_session_client_key
  ON patient_requests(session_id, client_request_key)
  WHERE client_request_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_responses_session_id ON staff_responses(session_id);
CREATE INDEX IF NOT EXISTS idx_responses_message_id ON staff_responses(message_id);
CREATE INDEX IF NOT EXISTS idx_history_message_id ON request_status_history(message_id);
