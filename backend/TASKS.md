# CampusShare Backend --- Implementation Tasks

## Phase 0 --- Repository Audit

-   [x] Inspect `frontend/js/storage.js` and document current object
    shapes and function signatures.
-   [x] Inspect `frontend/src/supabaseClient.js` and confirm the
    existing Auth client configuration.
-   [x] Inspect `frontend/js/profile.js` and confirm avatar upload path
    conventions.
-   [x] Identify all UI files calling localStorage helpers.
-   [x] Record current listing type, category, condition, and status
    values from the actual UI.
-   [x] Do not assume fields that are not present in the current
    application.

## Phase 1 --- Supabase Project Configuration

-   [x] Confirm local and production Supabase project settings.
-   [x] Configure localhost and Vercel redirect URLs in Supabase Auth.
-   [x] Confirm email/password and Google OAuth login/logout.
-   [x] Confirm `avatars` bucket settings and existing policies.
-   [x] Add `item-images` bucket with appropriate size and MIME
    restrictions (`backend/supabase/migrations/000_storage_buckets.sql`).
-   [x] Add `.env.example`; ensure real `.env` files are ignored by Git.

## Phase 2 --- Database Schema

-   [x] Create ordered SQL migration files (`001_create_core_tables.sql`,
    `002_indexes_and_constraints.sql`).
-   [x] Create `profiles` linked to `auth.users`.
-   [x] Add profile creation/synchronization workflow (`on_auth_user_created` trigger).
-   [x] Create `items` with checks for type, category, condition,
    status, and price.
-   [x] Create `wishlist` with unique `(user_id, item_id)`.
-   [x] Create `conversations` with participant and listing-owner
    integrity checks.
-   [x] Create `messages` with bounded body length and sender integrity.
-   [x] Create `transactions` with participant and status constraints.
-   [x] Create `reviews` with rating and uniqueness constraints.
-   [x] Create `notifications`.
-   [x] Add `updated_at` triggers where needed.
-   [x] Add indexes for listing filters, conversation lists, messages,
    and notifications.

## Phase 3 --- RLS and Storage Security

-   [x] Enable RLS on every exposed table (`003_enable_rls_and_policies.sql`).
-   [x] Add anonymous active-listing read policy.
-   [x] Add owner-only item insert/update/delete policies.
-   [x] Add safe public profile access (`public.public_profiles` view).
-   [x] Add own-user wishlist policies.
-   [x] Add participant-only conversation and message policies.
-   [x] Add participant-only transaction policies.
-   [x] Add review eligibility policies/functions.
-   [x] Add own-user notification read/update policies.
-   [x] Add storage read/upload/update/delete policies for `avatars` (`004_storage_policies.sql`).
-   [x] Add storage read/upload/update/delete policies for `item-images` (`004_storage_policies.sql`).
-   [x] Verify first folder segment equals `auth.uid()` for private
    upload operations (also updated `frontend/js/profile.js` upload paths to `${user.id}/...`).
-   [ ] Test anonymous, User A, and User B access before frontend
    integration (see `PHASE3_RLS_VERIFICATION.md`).

## Phase 4 --- Frontend Data Migration

-   [ ] Create async Supabase data functions in the existing storage
    module or a clearly separated repository module.
-   [ ] Replace localStorage reads/writes for marketplace data.
-   [ ] Update every caller to use `await`.
-   [ ] Add loading, empty, success, and error states.
-   [ ] Keep Auth and profile/avatar flows working.
-   [ ] Store Storage object paths in item rows.
-   [ ] Ensure user-generated strings are rendered safely.
-   [ ] Remove legacy localStorage marketplace writes only after
    successful verification.

## Phase 5 --- Messaging and Optional Features

-   [ ] Implement safe conversation creation/fetching.
-   [ ] Implement paginated message retrieval.
-   [ ] Implement message sending with participant validation.
-   [ ] Enable Realtime only after RLS and channel access are tested.
-   [ ] Add trusted notification creation.
-   [ ] Add transaction completion workflow.
-   [ ] Add reviews only after transaction rules are finalized.

## Phase 6 --- Optional Express API

-   [ ] Add Express only if a concrete server-side requirement exists.
-   [ ] Add health route and database connectivity check.
-   [ ] Add Supabase bearer-token verification middleware.
-   [ ] Derive user identity from the verified token.
-   [ ] Add request validation, CORS allowlist, rate limiting, and safe
    errors.
-   [ ] Keep service-role operations isolated and minimal.
-   [ ] Add API tests for owner and non-owner access.

## Phase 7 --- Release Checklist

-   [ ] Apply migrations to the intended Supabase project.
-   [ ] Test sign-up, login, Google OAuth, logout, and profile loading.
-   [ ] Test listing create/read/update/delete with two users.
-   [ ] Test active/inactive listing visibility.
-   [ ] Test wishlist isolation.
-   [ ] Test conversation and message isolation.
-   [ ] Test storage isolation across two users.
-   [ ] Verify no dummy data was introduced.
-   [ ] Verify no secrets are present in frontend bundles or Git.
-   [ ] Test production Vercel deployment and OAuth redirects.
-   [ ] Document rollback steps for database migrations and frontend
    deployment.
