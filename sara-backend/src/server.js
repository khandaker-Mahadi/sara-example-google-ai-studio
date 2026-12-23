import "dotenv/config";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { ApiError } from "./ai.js";
import { createApiRouter } from "./routes.js";

const DEFAULT_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function getAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS?.trim();
  if (!raw) return DEFAULT_ORIGINS;
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const allowedOrigins = getAllowedOrigins();
const windowMs = parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 60_000);
const chatMaxRequests = parsePositiveInt(process.env.RATE_LIMIT_MAX, 30);
const port = parsePositiveInt(process.env.PORT, 3000);

const app = express();
app.disable("x-powered-by");

if (process.env.TRUST_PROXY?.trim()) {
  const rawTrust = process.env.TRUST_PROXY.trim();
  app.set(
    "trust proxy",
    /^\d+$/.test(rawTrust) ? Number.parseInt(rawTrust, 10) : rawTrust === "true",
  );
}

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server, curl, and Postman requests without an Origin header.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(
        new ApiError("Origin not allowed by CORS policy.", 403, "CORS_DENIED"),
      );
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
  }),
);

app.use(express.json({ limit: "256kb" }));

const generalLimiter = rateLimit({
  windowMs,
  limit: Math.max(chatMaxRequests * 4, 120),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please slow down and try again shortly.",
    },
  },
});

const chatLimiter = rateLimit({
  windowMs,
  limit: chatMaxRequests,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many chat requests. Please wait a moment and try again.",
    },
  },
});

app.use("/api", generalLimiter, createApiRouter({ chatRateLimiter: chatLimiter }));

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: "Endpoint not found.",
    },
  });
});

app.use((err, _req, res, _next) => {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    });
  }

  if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Request body contains invalid JSON.",
      },
    });
  }

  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body exceeds the 256kb size limit.",
      },
    });
  }

  console.error("[sara-backend] Unexpected error:", err?.name || "Error");
  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred.",
    },
  });
});

const server = app.listen(port, () => {
  console.log(`Sara AI backend listening on http://localhost:${port}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
