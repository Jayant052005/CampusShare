# Phase 7 — Release Checklist & Rollback Guide

## 1. Pre-Release Verification Summary (Repo-Side)
- **Secrets Check:** No `service_role`, `sb_secret_`, or private keys exist in `frontend/` or tracked Git files. Only `.env.example` templates are tracked; `.env` and `.env.*` are ignored by `.gitignore`.
- **No Dummy Data:** `backend/supabase/migrations/` contains zero fabricated listings, users, messages, or transactions. Active `frontend/js/` modules (`storage.js`, `messages.js`, `marketplace.js`, `profile.js`, `wishlist.js`, `item-details.js`, `post-item.js`) read/write live Supabase data only.
  - *Cleanup note:* `frontend/js/auth.js` is an unreferenced legacy prototype file and `src/supabaseClient.js` is an unreferenced root duplicate; neither is loaded by any HTML page.

---

## 2. Database Migration Apply Order
Run in **Supabase Dashboard → SQL Editor** in exact numerical order:
1. `backend/supabase/migrations/000_storage_buckets.sql`
2. `backend/supabase/migrations/001_create_core_tables.sql`
3. `backend/supabase/migrations/002_indexes_and_constraints.sql`
4. `backend/supabase/migrations/003_enable_rls_and_policies.sql`
5. `backend/supabase/migrations/004_storage_policies.sql`
6. `backend/supabase/migrations/005_messaging_transactions_reviews.sql`

*(Optional if existing `auth.users` signed up before `001` was applied:)*
```sql
INSERT INTO public.profiles (id, name, avatar_url)
SELECT
  id,
  COALESCE(NULLIF(raw_user_meta_data->>'full_name', ''), split_part(email, '@', 1), 'Student'),
  COALESCE(raw_user_meta_data->>'avatar_url', raw_user_meta_data->>'picture')
FROM auth.users
ON CONFLICT (id) DO NOTHING;
```

---

## 3. Live Two-User Acceptance Checklist
Before marking release complete, verify in the deployed app:
1. **Auth:** Email/password sign-up, login, Google OAuth, logout, and `profiles` row creation.
2. **Listings CRUD & Visibility:** User A creates an `active` listing (with image uploaded to `item-images/<user_a>/...`), User B sees it in `explore.html`; User A pauses/marks `sold` → hidden from anonymous & User B, still visible to User A in `profile.html` / `my-listings.html`.
3. **Wishlist Isolation:** User A wishlists an item; User B does not see it in User B's `wishlist.html`.
4. **Messaging & Realtime:** User B messages User A on a listing → conversation created, real-time message delivery works, User C cannot read or insert into that thread.
5. **Storage Isolation:** User B cannot overwrite or delete objects under `avatars/<user_a>/` or `item-images/<user_a>/`.
6. **Production Vercel:** Verify `https://campusshare-frontend-swart.vercel.app` Google OAuth redirect and all page routes.

---

## 4. Rollback Procedures

### A. Frontend Rollback (Vercel / Git)
1. **Instant Vercel Rollback:** Open **Vercel Dashboard → Project → Deployments**, select the previous working deployment, and click **Promote to Production** (or run `vercel rollback`).
2. **Git Revert:**
   ```bash
   git revert <commit-sha>
   git push origin main
   ```

### B. Database Migration Rollback (Supabase SQL)
> **Warning:** Dropping tables deletes stored rows. Take a Supabase backup/snapshot before rolling back in production.

To roll back Phase 5 triggers/RPC/Realtime only (keeping tables intact):
```sql
DROP TRIGGER IF EXISTS trg_notify_on_message_created ON public.messages;
DROP FUNCTION IF EXISTS public.notify_on_message_created();
DROP FUNCTION IF EXISTS public.complete_transaction(UUID);
```

To roll back Phase 3 RLS & Storage policies:
```sql
DROP VIEW IF EXISTS public.public_profiles;
DROP TRIGGER IF EXISTS trg_notify_on_item_created ON public.items;
DROP TRIGGER IF EXISTS trg_prevent_message_content_mutation ON public.messages;
DROP TRIGGER IF EXISTS trg_prevent_notification_content_mutation ON public.notifications;
```

To roll back Phase 2 schema completely (destructive — dev/staging reset):
```sql
DROP TABLE IF EXISTS public.notifications, public.reviews, public.transactions,
  public.messages, public.conversations, public.wishlist, public.items, public.profiles CASCADE;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.set_updated_at();
```
