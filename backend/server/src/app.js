import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { loadConfig } from "./config/env.js";
import { createAnonClient, createUserScopedClient } from "./config/supabase.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createHealthRouter } from "./routes/health.js";
import { createItemsRouter } from "./routes/items.js";
import { createTransactionsRouter } from "./routes/transactions.js";

export function createApp(deps = {}) {
  const cfg = loadConfig();
  const app = express();

  app.use(helmet());
  app.use(express.json({ limit: "256kb" }));

  const allowedOrigins = deps.allowedOrigins || cfg.allowedOrigins;
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        return cb(new Error("Origin not allowed by CORS policy"));
      },
      credentials: true
    })
  );

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 200,
      standardHeaders: true,
      legacyHeaders: false
    })
  );

  const getAnonClient = deps.getAnonClient || createAnonClient;
  const getUserClient = deps.getUserClient || createUserScopedClient;

  const verifyToken = deps.verifyToken || (async token => {
    const anon = getAnonClient();
    const { data, error } = await anon.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user;
  });

  const checkDbHealth = deps.checkDbHealth || (async () => {
    const anon = getAnonClient();
    const { error } = await anon.from("items").select("id").limit(1);
    return !error;
  });

  const requireAuth = createAuthMiddleware({ verifyToken, getUserClient });

  app.use("/api/v1", createHealthRouter({ checkDbHealth }));
  app.use("/api/v1", createItemsRouter({ requireAuth, getAnonClient }));
  app.use("/api/v1", createTransactionsRouter({ requireAuth }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
