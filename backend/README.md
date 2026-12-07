# CampusShare — Backend & Database Architecture

> **Backend specification and setup guide for the CampusShare peer-to-peer campus marketplace.**

---

## 📌 Current Status & Overview

CampusShare currently runs a **Supabase-backed authentication and avatar storage layer** alongside a client-side `localStorage` data layer (`frontend/js/storage.js`).

This `backend/` directory is reserved for:
1. **Supabase SQL schema, Row Level Security (RLS) policies, and Storage bucket rules** (recommended primary backend), and/or
2. **An optional Node.js + Express REST API** for custom server-side business logic, moderation, and notifications.

### Currently Integrated Services
- **Authentication:** Supabase Auth (Email/Password & Google OAuth) configured in `frontend/src/supabaseClient.js`
- **Object Storage:** Supabase Storage bucket `avatars` used in `frontend/js/profile.js`
- **Currency Standard:** Indian Rupees (`₹ INR`)

---

## 🛠️ Recommended Backend Stack

- **Database:** PostgreSQL (via Supabase)
- **Auth:** Supabase Auth (JWT + Google OAuth)
- **File Storage:** Supabase Storage (`avatars`, `item-images`)
- **Optional API Server:** Node.js (v20+) + Express.js with `@supabase/supabase-js` service role verification

---

## 🗄️ Database Schema (Aligned with `frontend/js/storage.js`)

| Table | Purpose | Key Columns |
|---|---|---|
| `profiles` | Student profiles synced with `auth.users` | `id (uuid, PK)`, `name`, `email`, `university`, `major`, `avatar_url`, `created_at` |
| `items` | Marketplace listings (`sell`, `lend`, `donate`, `exchange`) | `id (uuid, PK)`, `seller_id (FK -> profiles.id)`, `title`, `description`, `category`, `type`, `condition`, `price_inr`, `pickup_location`, `images (text[])`, `status`, `created_at` |
| `wishlist` | Saved user bookmarks | `id (uuid, PK)`, `user_id (FK)`, `item_id (FK)`, `created_at` |
| `conversations` | Peer-to-peer chat threads per item | `id (uuid, PK)`, `item_id (FK)`, `buyer_id (FK)`, `seller_id (FK)`, `updated_at` |
| `messages` | Individual chat messages | `id (uuid, PK)`, `conversation_id (FK)`, `sender_id (FK)`, `body`, `is_read`, `created_at` |
| `transactions` | Completed sales, lends, donations, and swaps | `id (uuid, PK)`, `item_id (FK)`, `buyer_id (FK)`, `seller_id (FK)`, `type`, `amount_inr`, `status`, `created_at` |
| `reviews` | Peer trust ratings | `id (uuid, PK)`, `transaction_id (FK)`, `reviewer_id (FK)`, `reviewee_id (FK)`, `rating (1-5)`, `comment`, `created_at` |
| `notifications` | User alerts (messages, listing updates) | `id (uuid, PK)`, `user_id (FK)`, `type`, `message`, `is_read`, `created_at` |

### Supported Listing Enums
- **Listing Types:** `sell`, `lend`, `donate`, `exchange`
- **Categories:** `Books`, `Notes`, `Electronics`, `Stationery`, `Lab Equipment`, `Project Materials`, `Hostel Items`, `Bags`, `Sports`, `Other`
- **Item Status:** `active`, `reserved`, `sold`, `completed`, `archived`

---

## 🔐 Security & Row Level Security (RLS)

All tables should have **RLS enabled**:
- **`profiles`:** Public read for verified campus fields; `INSERT`/`UPDATE` restricted to `auth.uid() = id`.
- **`items`:** Public `SELECT` for `status = 'active'`; `INSERT`/`UPDATE`/`DELETE` restricted to `auth.uid() = seller_id`.
- **`wishlist` / `notifications`:** Full access restricted to `auth.uid() = user_id`.
- **`conversations` / `messages`:** Access restricted to `auth.uid() IN (buyer_id, seller_id)`.
- **Storage (`avatars`, `item-images`):** Public read; authenticated upload/delete scoped to the user's folder (`{user_id}/*`).

---

## 🌐 Planned REST API Endpoints (If Using Node/Express)

Base URL: `/api/v1`

### Health
- `GET /health` — Service & database connectivity check

### Listings (`/items`)
- `GET /items` — Filter by `q`, `category`, `type`, `condition`, `minPrice`, `maxPrice`
- `GET /items/:id` — Fetch single listing with seller profile summary
- `POST /items` — Create listing *(Auth required)*
- `PATCH /items/:id` — Update listing or mark sold *(Owner only)*
- `DELETE /items/:id` — Remove listing *(Owner only)*

### Wishlist (`/wishlist`)
- `GET /wishlist` — Get current user's saved items *(Auth required)*
- `POST /wishlist/:itemId` — Save item *(Auth required)*
- `DELETE /wishlist/:itemId` — Remove saved item *(Auth required)*

### Messaging (`/conversations`)
- `GET /conversations` — List active user threads *(Auth required)*
- `POST /conversations` — Start or fetch thread for an `item_id` *(Auth required)*
- `GET /conversations/:id/messages` — Fetch messages *(Participant only)*
- `POST /conversations/:id/messages` — Send message *(Participant only)*

---

## ⚙️ Environment Variables (`.env.example`)

If running a Node/Express backend in `backend/`, configure:

```env
PORT=5000
NODE_ENV=development

# Frontend Origin (for CORS & OAuth redirects)
CLIENT_URL=http://localhost:3000

# Supabase Configuration
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

> **Note:** Never commit `.env` files or expose `SUPABASE_SERVICE_ROLE_KEY` in `frontend/`.

---

## 🚀 Migration Roadmap (From `localStorage` to Backend)

1. Provision PostgreSQL tables and RLS policies in Supabase.
2. Add an `item-images` bucket alongside the existing `avatars` bucket.
3. Replace `localStorage` CRUD helpers in `frontend/js/storage.js` with async Supabase / API calls while preserving function signatures (`getItems`, `saveItem`, `toggleWishlist`, etc.).
4. Replace hardcoded OAuth `redirectTo` URLs in `frontend/html/login.html` and `frontend/html/register.html` with `window.location.origin` (and whitelist both local and Vercel URLs in Supabase Auth settings).
5. Sanitize all user-generated strings before rendering in the DOM.