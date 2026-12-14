require("dotenv").config();

const cors = require("cors");
const express = require("express");
const authRouter = require("./routes/auth");
const admissionsRouter = require("./routes/admissions");
const studentsRouter = require("./routes/students");
const performanceRouter = require("./routes/performance");
const analyticsRouter = require("./routes/analytics");
const resumesRouter = require("./routes/resumes");
const careersRouter = require("./routes/careers");
const learningPathsRouter = require("./routes/learningPaths");
const interviewsRouter = require("./routes/interviews");
const { authenticate } = require("./middleware/authenticate");
const errorHandler = require("./middleware/errorHandler");
const httpError = require("./middleware/httpError");

const port = process.env.PORT || 5000;
const host = process.env.HOST?.trim() || "0.0.0.0";

function getCorsOrigins() {
  const configuredOrigins = process.env.CORS_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean) ?? [];

  if (configuredOrigins.length === 0) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("CORS_ORIGINS must contain the production frontend origin.");
    }
    return ["http://localhost:5173"];
  }

  for (const origin of configuredOrigins) {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new Error("CORS_ORIGINS must contain valid HTTP(S) origins.");
    }
    if (
      !["http:", "https:"].includes(parsedOrigin.protocol) ||
      parsedOrigin.origin !== origin
    ) {
      throw new Error("CORS_ORIGINS must contain valid HTTP(S) origins without paths.");
    }
  }

  return [...new Set(configuredOrigins)];
}

function createApp({
  authenticationMiddleware = authenticate,
  corsOrigins = getCorsOrigins(),
} = {}) {
  const app = express();

  app.use(cors({ origin: corsOrigins }));
  app.use(express.json({ limit: "32kb" }));

  app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.use("/api", authenticationMiddleware);
  app.use("/api/auth", authRouter);
  app.use("/api/admissions", admissionsRouter);
  app.use("/api/students", studentsRouter);
  app.use("/api/performance", performanceRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/resumes", resumesRouter);
  app.use("/api/careers", careersRouter);
  app.use("/api/learning-paths", learningPathsRouter);
  app.use("/api/interviews", interviewsRouter);

  app.use((req, res, next) => {
    next(httpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
  });

  app.use(errorHandler);
  return app;
}

if (require.main === module) {
  createApp().listen(port, host, () => {
    console.log(`EduPath AI server listening on http://${host}:${port}`);
  });
}

module.exports = { createApp };
