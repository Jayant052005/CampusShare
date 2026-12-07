import { Router } from "express";
import { ApiError } from "../middleware/errorHandler.js";

export function createTransactionsRouter({ requireAuth }) {
  const router = Router();

  router.post("/transactions/:id/complete", requireAuth, async (req, res, next) => {
    try {
      const { data, error } = await req.supabase.rpc("complete_transaction", {
        p_transaction_id: req.params.id
      });

      if (error) {
        const msg = error.message || "Could not complete transaction.";
        if (msg.toLowerCase().includes("participants")) {
          throw new ApiError(403, "FORBIDDEN", msg);
        }
        throw new ApiError(400, "TRANSACTION_ERROR", msg);
      }

      res.json({ data, error: null });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
