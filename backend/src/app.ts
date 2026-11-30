import { Express, NextFunction, Request, Response } from "express";
import express from "express";
import cors from 'cors'
import cookieParser from "cookie-parser";

const app:Express = express()
app.set('trust proxy', 1);

const allowedOrigins = Array.from(
  new Set([
    ...(process.env.CORS_ORIGIN || "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    "http://localhost:3000",
  ])
);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(express.json({limit: '5mb'}))

app.use(express.urlencoded({ extended:true, limit:'5mb'}))


app.use(cookieParser());


import authRouter from './features/auth/auth.routes.js';
import problemsRouter from './features/problems/problems.routes.js';
import submissionsRouter from './features/submissions/submissions.routes.js';
import ApiError from "./utils/ApiError.js";
import { logger } from "./utils/logger.js";
import { leaderboardRouter } from "./features/leaderboard/leaderboard.routes.js";
import { healthRouter } from "./features/health/health.routes.js";
import moderatorRouter from "./features/moderator/moderator.routes.js";
import adminRouter from "./features/admin/admin.routes.js";
import contestRouter from "./features/contest/contest.routes.js";
import eventsRouter from "./features/events/events.routes.js";

app.use('/api/v1', authRouter);
app.use('/api/v1', problemsRouter);
app.use('/api/v1', submissionsRouter);
app.use('/api/v1', leaderboardRouter);
app.use('/api/v1', healthRouter);
app.use("/api/v1", moderatorRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1", contestRouter);
app.use("/api/v1", eventsRouter);

app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({ success: false, message: err.message });
  }

  logger.error(`Unhandled error: ${err instanceof Error ? err.name : "unknown"}`);
  return res.status(500).json({ success: false, message: "Internal server error." });
});

export default app
