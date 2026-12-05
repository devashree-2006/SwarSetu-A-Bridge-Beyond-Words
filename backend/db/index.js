import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { hashPassword } from "../utils/auth.js";

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbAdapter = null;

function convertPgParamsToSqlite(sql) {
  return sql.replace(/\$(\d+)/g, "?");
}

function normalizeBooleanForSqlite(val) {
  if (typeof val === "boolean") return val ? 1 : 0;
  return val;
}

const POSTGRES_SCHEMA_SQL = `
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

ALTER TABLE patient_requests ADD COLUMN IF NOT EXISTS parent_request_id TEXT REFERENCES patient_requests(id) ON DELETE SET NULL;
ALTER TABLE patient_requests ADD COLUMN IF NOT EXISTS needs_clarification BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE patient_requests ADD COLUMN IF NOT EXISTS clarification_note TEXT;
ALTER TABLE staff_responses ADD COLUMN IF NOT EXISTS needs_clarification BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE staff_responses ADD COLUMN IF NOT EXISTS clarification_note TEXT;
ALTER TABLE staff_responses ADD COLUMN IF NOT EXISTS clarification_requested_at TIMESTAMPTZ;
ALTER TABLE staff_responses ADD COLUMN IF NOT EXISTS in_reply_to_response_id TEXT;
ALTER TABLE staff_responses ADD COLUMN IF NOT EXISTS clarification_resolved BOOLEAN NOT NULL DEFAULT FALSE;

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
`;

const SQLITE_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS staff_accounts (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patient_sessions (
  session_id TEXT PRIMARY KEY,
  session_token_hash TEXT NOT NULL,
  preferred_language TEXT NOT NULL DEFAULT 'en',
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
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
  needs_clarification INTEGER NOT NULL DEFAULT 0,
  clarification_note TEXT,
  response_id TEXT,
  client_request_key TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  confirmed_at TEXT
);

CREATE TABLE IF NOT EXISTS staff_responses (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES patient_requests(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES patient_sessions(session_id) ON DELETE CASCADE,
  staff_id TEXT REFERENCES staff_accounts(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  needs_clarification INTEGER NOT NULL DEFAULT 0,
  clarification_note TEXT,
  clarification_requested_at TEXT,
  in_reply_to_response_id TEXT,
  clarification_resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS request_status_history (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES patient_requests(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_requests_session_id ON patient_requests(session_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON patient_requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_priority ON patient_requests(priority);
CREATE INDEX IF NOT EXISTS idx_requests_created_at ON patient_requests(created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_requests_session_client_key
  ON patient_requests(session_id, client_request_key)
  WHERE client_request_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_responses_session_id ON staff_responses(session_id);
CREATE INDEX IF NOT EXISTS idx_responses_message_id ON staff_responses(message_id);
CREATE INDEX IF NOT EXISTS idx_history_message_id ON request_status_history(message_id);
`;

function ensureSqliteColumns(db, tableName, columns) {
  const existing = new Set(
    db.prepare(`PRAGMA table_info(${tableName})`).all().map((col) => col.name)
  );
  for (const [colName, colDef] of columns) {
    if (!existing.has(colName)) {
      db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDef}`);
    }
  }
}

async function createPostgresAdapter(connectionString) {
  const useSsl =
    process.env.PGSSLMODE === "disable"
      ? false
      : process.env.NODE_ENV === "production" ||
          connectionString.includes("render.com") ||
          process.env.PGSSLMODE === "require"
        ? { rejectUnauthorized: false }
        : false;

  const pool = new Pool({
    connectionString,
    ssl: useSsl
  });

  await pool.query("SELECT 1");
  await pool.query(POSTGRES_SCHEMA_SQL);

  return {
    mode: "postgres",
    async query(sql, params = []) {
      const result = await pool.query(sql, params);
      return result.rows;
    },
    async queryOne(sql, params = []) {
      const result = await pool.query(sql, params);
      return result.rows[0] || null;
    },
    async execute(sql, params = []) {
      const result = await pool.query(sql, params);
      return { rowCount: result.rowCount };
    },
    async close() {
      await pool.end();
    }
  };
}

async function createSqliteAdapter() {
  const { DatabaseSync } = await import("node:sqlite");
  const defaultPath = path.resolve(__dirname, "..", "data", "swarsetu.db");
  const sqlitePath = process.env.SQLITE_PATH || defaultPath;

  fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  const db = new DatabaseSync(sqlitePath);
  db.exec(SQLITE_SCHEMA_SQL);
  ensureSqliteColumns(db, "patient_requests", [
    ["parent_request_id", "TEXT REFERENCES patient_requests(id) ON DELETE SET NULL"],
    ["needs_clarification", "INTEGER NOT NULL DEFAULT 0"],
    ["clarification_note", "TEXT"]
  ]);
  ensureSqliteColumns(db, "staff_responses", [
    ["needs_clarification", "INTEGER NOT NULL DEFAULT 0"],
    ["clarification_note", "TEXT"],
    ["clarification_requested_at", "TEXT"],
    ["in_reply_to_response_id", "TEXT"],
    ["clarification_resolved", "INTEGER NOT NULL DEFAULT 0"]
  ]);
  db.exec("CREATE INDEX IF NOT EXISTS idx_requests_parent_id ON patient_requests(parent_request_id);");

  return {
    mode: "sqlite",
    sqlitePath,
    async query(sql, params = []) {
      const stmt = db.prepare(convertPgParamsToSqlite(sql));
      return stmt.all(...params.map(normalizeBooleanForSqlite));
    },
    async queryOne(sql, params = []) {
      const stmt = db.prepare(convertPgParamsToSqlite(sql));
      return stmt.get(...params.map(normalizeBooleanForSqlite)) || null;
    },
    async execute(sql, params = []) {
      const stmt = db.prepare(convertPgParamsToSqlite(sql));
      const info = stmt.run(...params.map(normalizeBooleanForSqlite));
      return { rowCount: Number(info.changes || 0) };
    },
    async close() {
      db.close();
    }
  };
}

async function seedInitialStaffAccount(adapter) {
  const username = (process.env.STAFF_BOOTSTRAP_USERNAME || "").trim();
  const password = process.env.STAFF_BOOTSTRAP_PASSWORD || "";
  const displayName = (
    process.env.STAFF_BOOTSTRAP_NAME || "Hospital Staff"
  ).trim();

  const existingCountRow = await adapter.queryOne(
    "SELECT COUNT(*) AS cnt FROM staff_accounts"
  );
  const existingCount = Number(existingCountRow?.cnt || 0);

  if (!username || !password) {
    if (existingCount === 0) {
      console.warn(
        "WARNING: No staff accounts exist in database. Set STAFF_BOOTSTRAP_USERNAME and STAFF_BOOTSTRAP_PASSWORD in environment variables to provision an initial staff account."
      );
    }
    return;
  }

  const existingUser = await adapter.queryOne(
    "SELECT id FROM staff_accounts WHERE username = $1",
    [username]
  );

  if (existingUser) {
    return;
  }

  if (password.length < 8) {
    throw new Error(
      "STAFF_BOOTSTRAP_PASSWORD must be at least 8 characters long."
    );
  }

  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  await adapter.execute(
    `INSERT INTO staff_accounts (id, username, display_name, role, password_hash, is_active, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [randomUUID(), username, displayName, "staff", passwordHash, true, now]
  );

  console.log(`Provisioned initial staff account: ${username}`);
}

export async function initDatabase() {
  if (dbAdapter) {
    return dbAdapter;
  }

  const isProduction = process.env.NODE_ENV === "production";
  const databaseUrl = (process.env.DATABASE_URL || "").trim();

  if (isProduction && !databaseUrl) {
    throw new Error(
      "DATABASE_URL is required when NODE_ENV=production. Refusing to start without persistent PostgreSQL configuration."
    );
  }

  if (databaseUrl) {
    dbAdapter = await createPostgresAdapter(databaseUrl);
    console.log("Connected to PostgreSQL database.");
  } else {
    dbAdapter = await createSqliteAdapter();
    console.log(
      `DATABASE_URL not set; using local SQLite persistence at ${dbAdapter.sqlitePath}`
    );
  }

  await seedInitialStaffAccount(dbAdapter);
  return dbAdapter;
}

export function getDb() {
  if (!dbAdapter) {
    throw new Error("Database not initialized. Call initDatabase() first.");
  }
  return dbAdapter;
}

export async function closeDatabase() {
  if (dbAdapter) {
    await dbAdapter.close();
    dbAdapter = null;
  }
}
