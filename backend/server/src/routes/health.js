import { Router } from "express";

export function createHealthRouter({ checkDbHealth }) {
  const router = Router();

  router.get("/health", async (_req, res, next) => {
    try {
      const dbOk = await checkDbHealth();
      res.status(dbOk ? 200 : 503).json({
        data: {
          status: dbOk ? "ok" : "degraded",
          database: dbOk ? "connected" : "unreachable",
          timestamp: new Date().toISOString()
        },
        error: dbOk ? null : { code: "DB_UNAVAILABLE", message: "Database connectivity check failed." }
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
