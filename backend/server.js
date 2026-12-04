import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { initDatabase, getDb } from "./db/index.js";
import { getAuthSecret } from "./utils/auth.js";
import authRoutes from "./routes/auth.js";
import messageRoutes from "./routes/messages.js";
import responseRoutes from "./routes/responses.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === "production";

app.disable("x-powered-by");
if (isProduction) {
  app.set("trust proxy", 1);
}

function getAllowedOrigins() {
  const configured = [
    ...(process.env.ALLOWED_ORIGINS || "").split(","),
    process.env.FRONTEND_URL || ""
  ]
    .map((item) => item.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  if (configured.length > 0) {
    return configured;
  }

  if (isProduction) {
    return [];
  }

  return [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173"
  ];
}

const allowedOrigins = getAllowedOrigins();

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser / same-origin requests with no Origin header
      if (!origin) {
        return callback(null, true);
      }

      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }

      if (!isProduction && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(normalized)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed by CORS policy"));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Session-Token"]
  })
);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

app.use(express.json({ limit: "20kb" }));

app.get("/api/health", async (req, res) => {
  try {
    const db = getDb();
    await db.queryOne("SELECT 1 AS ok");
    return res.json({
      success: true,
      message: "SwarSetu backend is running!",
      database: db.mode
    });
  } catch {
    return res.status(503).json({
      success: false,
      error: "Database unavailable"
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/responses", responseRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "API endpoint not found"
  });
});

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      error: "Malformed JSON payload"
    });
  }

  if (err?.message === "Origin not allowed by CORS policy") {
    return res.status(403).json({
      success: false,
      error: "CORS origin not allowed"
    });
  }

  console.error("Unhandled server error:", err?.message || err);
  return res.status(500).json({
    success: false,
    error: "Internal server error"
  });
});

async function startServer() {
  // Validate auth secret and initialize database before accepting traffic
  getAuthSecret();
  await initDatabase();

  app.listen(PORT, () => {
    console.log(`SwarSetu backend running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start SwarSetu backend:", err.message);
  process.exit(1);
});
