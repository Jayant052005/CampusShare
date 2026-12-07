# Phase 1 — Supabase Project Configuration Checklist

## 1. Confirmed Project Client Settings
- **Frontend Supabase client:** `frontend/src/supabaseClient.js`
- **Configured Project URL:** `https://ymxdypzryicdpkdgcprg.supabase.co`
- **Publishable Key:** configured in `frontend/src/supabaseClient.js` (safe for browser use; never place `SUPABASE_SERVICE_ROLE_KEY` in `frontend/`).

## 2. Auth Redirect URLs (Dashboard Action Required)
`frontend/html/login.html` and `frontend/html/register.html` now dynamically select `window.location.origin` on `localhost` / `127.0.0.1` and `https://campusshare-frontend-swart.vercel.app` in production.

In **Supabase Dashboard → Authentication → URL Configuration**, ensure:
- **Site URL:** `https://campusshare-frontend-swart.vercel.app`
- **Redirect URLs:**
  - `http://localhost:3000/**`
  - `http://localhost:5500/**`
  - `http://127.0.0.1:3000/**`
  - `http://127.0.0.1:5500/**`
  - `https://campusshare-frontend-swart.vercel.app/`

## 3. Storage Buckets (`000_storage_buckets.sql`)
Run `backend/supabase/migrations/000_storage_buckets.sql` in the **Supabase SQL Editor** (or via `supabase db push`) to ensure:
- `avatars`: public read, `2 MB` max file size, MIME types `image/jpeg`, `image/png`, `image/webp`, `image/gif`.
- `item-images`: public read, `5 MB` max file size, MIME types `image/jpeg`, `image/png`, `image/webp`.

*(Storage upload/update/delete RLS policies are defined in Phase 3.)*
