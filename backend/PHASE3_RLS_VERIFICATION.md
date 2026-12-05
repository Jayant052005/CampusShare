# Phase 3 — RLS & Storage Verification Guide

Run `003_enable_rls_and_policies.sql` and `004_storage_policies.sql` in **Supabase Dashboard → SQL Editor**, then verify all three roles (**Anonymous**, **User A**, **User B**) before Phase 4 frontend integration.

## Verification Checklist
1. **Anonymous (`anon`)**:
   - `SELECT * FROM public.items;` → returns **only** rows with `status = 'active'`.
   - `SELECT * FROM public.public_profiles;` → succeeds (public columns only).
   - `SELECT * FROM public.profiles;`, `wishlist`, `conversations`, `messages`, `transactions`, `notifications` → returns 0 rows / permission denied.
   - `INSERT` into `items` → fails with RLS violation.

2. **User A (`auth.uid() = user_a`)**:
   - Can `INSERT`/`UPDATE`/`DELETE` own `items` (`seller_id = user_a`), and `SELECT` own `paused`/`sold` items.
   - Cannot `INSERT` an item with `seller_id = user_b`.
   - Can `INSERT`/`SELECT`/`DELETE` own `wishlist` rows.
   - Can upload/update/delete in `avatars/<user_a>/...` and `item-images/<user_a>/...`.
   - Cannot upload/delete in `avatars/<user_b>/...` or `item-images/<user_b>/...`.

3. **User B (`auth.uid() = user_b`)**:
   - Cannot `UPDATE`/`DELETE` User A's `items`.
   - Cannot `SELECT` User A's `wishlist` or `notifications`.
   - Cannot `SELECT` or `INSERT` `messages` in a conversation between User A and a third party.
   - Can `INSERT` a `review` **only** for a `completed` transaction where User B is a participant.
