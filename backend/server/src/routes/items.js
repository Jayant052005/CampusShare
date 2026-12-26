import { Router } from "express";
import { ApiError } from "../middleware/errorHandler.js";

const VALID_TYPES = ["sell", "lend", "donate", "exchange"];
const VALID_CATEGORIES = [
  "Books", "Notes", "Electronics", "Stationery", "Lab Equipment",
  "Project Materials", "Hostel Items", "Bags", "Sports", "Other"
];
const VALID_CONDITIONS = ["Brand New", "Like New", "Good", "Fair"];
const VALID_STATUSES = ["active", "paused", "reserved", "sold", "completed", "archived"];

function validateCreateItem(body) {
  if (!body || typeof body !== "object") {
    throw new ApiError(400, "VALIDATION_ERROR", "Request body must be a JSON object.");
  }
  const title = String(body.title || "").trim();
  if (!title || title.length > 150) {
    throw new ApiError(400, "VALIDATION_ERROR", "Title is required and must be <= 150 characters.");
  }
  const type = String(body.type || "").toLowerCase();
  if (!VALID_TYPES.includes(type)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid listing type.");
  }
  if (!VALID_CATEGORIES.includes(body.category)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid listing category.");
  }
  if (!VALID_CONDITIONS.includes(body.condition)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid listing condition.");
  }
  const pricePaise = body.price_paise !== undefined && body.price_paise !== null
    ? Number(body.price_paise)
    : 0;
  if (!Number.isInteger(pricePaise) || pricePaise < 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "price_paise must be a non-negative integer.");
  }
  if (type === "sell" && pricePaise <= 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "Sell listings must have price_paise > 0.");
  }
  if (type === "donate" && pricePaise !== 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "Donate listings must have price_paise = 0.");
  }

  const origPaise = body.original_price_paise !== undefined && body.original_price_paise !== null
    ? Number(body.original_price_paise)
    : null;
  if (origPaise !== null && (!Number.isInteger(origPaise) || origPaise < 0)) {
    throw new ApiError(400, "VALIDATION_ERROR", "original_price_paise must be a non-negative integer.");
  }
  const depositPaise = body.deposit_paise !== undefined && body.deposit_paise !== null
    ? Number(body.deposit_paise)
    : null;
  if (depositPaise !== null && (!Number.isInteger(depositPaise) || depositPaise < 0)) {
    throw new ApiError(400, "VALIDATION_ERROR", "deposit_paise must be a non-negative integer.");
  }

  return {
    title,
    description: String(body.description || "").trim().slice(0, 4000),
    category: body.category,
    type,
    condition: body.condition,
    price_paise: pricePaise,
    original_price_paise: origPaise,
    negotiable: Boolean(body.negotiable),
    lend_duration: type === "lend" && body.lend_duration ? String(body.lend_duration).trim().slice(0, 60) : null,
    deposit_paise: type === "lend" ? depositPaise : null,
    exchange_for: type === "exchange" && body.exchange_for ? String(body.exchange_for).trim().slice(0, 300) : null,
    pickup_location: String(body.pickup_location || "Campus Center").trim().slice(0, 200),
    images: Array.isArray(body.images) ? body.images.map(String) : []
  };
}

export function createItemsRouter({ requireAuth, getAnonClient }) {
  const router = Router();

  router.get("/items", async (req, res, next) => {
    try {
      const sb = getAnonClient();
      let query = sb
        .from("items")
        .select(`
          id, seller_id, title, description, category, type, condition,
          price_paise, original_price_paise, negotiable, lend_duration,
          deposit_paise, exchange_for, pickup_location, images, status,
          views_count, created_at, updated_at,
          seller:public_profiles!seller_id (id, name, university, avatar_url, verified)
        `)
        .eq("status", "active")
        .order("created_at", { ascending: false });

      if (req.query.category) query = query.eq("category", String(req.query.category));
      if (req.query.type) query = query.eq("type", String(req.query.type));
      if (req.query.condition) query = query.eq("condition", String(req.query.condition));

      const { data, error } = await query;
      if (error) throw new ApiError(500, "DB_ERROR", error.message);

      res.json({ data: data || [], error: null });
    } catch (err) {
      next(err);
    }
  });

  router.get("/items/:id", async (req, res, next) => {
    try {
      const sb = getAnonClient();
      const { data, error } = await sb
        .from("items")
        .select("*")
        .eq("id", req.params.id)
        .maybeSingle();

      if (error) throw new ApiError(500, "DB_ERROR", error.message);
      if (!data) throw new ApiError(404, "NOT_FOUND", "Listing not found.");

      res.json({ data, error: null });
    } catch (err) {
      next(err);
    }
  });

  router.post("/items", requireAuth, async (req, res, next) => {
    try {
      const payload = validateCreateItem(req.body);
      // Derive seller_id strictly from verified JWT user
      payload.seller_id = req.user.id;
      payload.status = "active";

      const { data, error } = await req.supabase
        .from("items")
        .insert(payload)
        .select("*")
        .single();

      if (error) throw new ApiError(400, "INSERT_FAILED", error.message);
      res.status(201).json({ data, error: null });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/items/:id", requireAuth, async (req, res, next) => {
    try {
      const { data: existing, error: fetchErr } = await req.supabase
        .from("items")
        .select("id, seller_id")
        .eq("id", req.params.id)
        .maybeSingle();

      if (fetchErr) throw new ApiError(500, "DB_ERROR", fetchErr.message);
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Listing not found.");
      if (String(existing.seller_id) !== String(req.user.id)) {
        throw new ApiError(403, "FORBIDDEN", "Only the listing owner can update this item.");
      }

      const updates = {};
      if (req.body.title !== undefined) updates.title = String(req.body.title).trim();
      if (req.body.description !== undefined) updates.description = String(req.body.description).trim();
      if (req.body.status !== undefined) {
        if (!VALID_STATUSES.includes(req.body.status)) {
          throw new ApiError(400, "VALIDATION_ERROR", "Invalid listing status.");
        }
        updates.status = req.body.status;
      }

      const { data, error } = await req.supabase
        .from("items")
        .update(updates)
        .eq("id", req.params.id)
        .eq("seller_id", req.user.id)
        .select("*")
        .single();

      if (error) throw new ApiError(400, "UPDATE_FAILED", error.message);
      res.json({ data, error: null });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/items/:id", requireAuth, async (req, res, next) => {
    try {
      const { data: existing, error: fetchErr } = await req.supabase
        .from("items")
        .select("id, seller_id")
        .eq("id", req.params.id)
        .maybeSingle();

      if (fetchErr) throw new ApiError(500, "DB_ERROR", fetchErr.message);
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Listing not found.");
      if (String(existing.seller_id) !== String(req.user.id)) {
        throw new ApiError(403, "FORBIDDEN", "Only the listing owner can delete this item.");
      }

      const { error } = await req.supabase
        .from("items")
        .delete()
        .eq("id", req.params.id)
        .eq("seller_id", req.user.id);

      if (error) throw new ApiError(400, "DELETE_FAILED", error.message);
      res.json({ data: { deleted: true, id: req.params.id }, error: null });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
