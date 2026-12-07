# CampusShare Backend --- Project Memory

This file records stable project decisions and current implementation
context. Update it when an architectural decision changes.

## Project

-   **Name:** CampusShare
-   **Purpose:** Peer-to-peer campus marketplace for students to sell,
    lend, donate, and exchange educational and campus items.
-   **Currency:** Indian Rupees (INR).
-   **Frontend:** Existing HTML/CSS/JavaScript application.
-   **Production frontend URL previously provided:**
    `https://campusshare-kappa.vercel.app`
-   **Authentication:** Supabase Auth with email/password and Google
    OAuth.
-   **Existing Supabase client:** `frontend/src/supabaseClient.js`
-   **Existing avatar flow:** Supabase Storage bucket `avatars`, used by
    `frontend/js/profile.js`.
-   **Current marketplace persistence:** `localStorage` via
    `frontend/js/storage.js`.

## Agreed Backend Direction

-   Supabase PostgreSQL is the primary database.
-   Supabase Auth remains the identity provider.
-   Supabase Storage holds avatars and listing images.
-   RLS is mandatory for every exposed table.
-   Express is optional, not required for ordinary CRUD.
-   If Express is introduced, it must verify Supabase access tokens and
    keep the service-role key server-side.
-   The migration should preserve the existing frontend structure and
    user experience wherever possible.

## Planned Tables

1.  `profiles`
2.  `items`
3.  `wishlist`
4.  `conversations`
5.  `messages`
6.  `transactions`
7.  `reviews`
8.  `notifications`

## Supported Listing Values

-   Types: `sell`, `lend`, `donate`, `exchange`
-   Categories: `Books`, `Notes`, `Electronics`, `Stationery`,
    `Lab Equipment`, `Project Materials`, `Hostel Items`, `Bags`,
    `Sports`, `Other`
-   Conditions (verified from UI): `Brand New`, `Like New`, `Good`, `Fair`
-   Statuses: `active`, `paused`, `sold` (plus planned `reserved`, `completed`, `archived`)
-   Lend fields (verified from UI): `lendDuration` (`1 Semester`, `Half Semester`, `1 Month`, `2 Weeks`, `Exam Week`) and numeric `deposit`

## Important Security Decisions

-   Never expose the Supabase service-role key to frontend code.
-   Derive ownership and sender identity from `auth.uid()` / verified
    JWT, not arbitrary client input.
-   Public item browsing should expose active listings only.
-   Owners manage only their own listings.
-   Wishlist and notifications are private to their owner.
-   Conversations and messages are accessible only to participants.
-   Public profile data must be deliberately limited; RLS alone cannot
    hide individual columns.
-   Storage uploads/deletes must be scoped to the authenticated user's
    folder.
-   User-generated text must be rendered safely to prevent XSS.

## Migration Notes

-   Convert localStorage-backed marketplace helpers to async Supabase
    calls.
-   Update callers to use `await` and handle loading/errors.
-   Do not silently fall back to localStorage after backend errors.
-   Do not insert fabricated listings or dummy marketplace records.
-   Preserve the existing Google OAuth and avatar functionality.
-   Whitelist both local development and production redirect URLs in
    Supabase Auth.

## Open Decisions to Resolve During Implementation

-   Exact allowed `condition` values based on the existing frontend.
-   Whether `lend` listings have a price/deposit or are always free.
-   Whether `exchange` listings may include a cash difference.
-   Whether users may wishlist their own listings.
-   Whether one buyer can create more than one conversation for the same
    listing.
-   Whether reviews are public and which transaction participant may
    review whom.
-   Whether item images are public or should use signed URLs.
-   Whether profile email is displayed from Auth or synchronized into a
    protected table.
-   Whether an Express API is actually needed.

## Current Status

-   Phases 0–6 implemented in repo:
    -   SQL migrations `000`–`005` (`backend/supabase/migrations/`) covering buckets, schema, indexes, RLS, storage policies, messaging triggers, `complete_transaction` RPC, and Realtime.
    -   Frontend migrated to async Supabase repository (`frontend/js/storage.js`) and Realtime messaging (`frontend/js/messages.js`) with `escapeHtml` sanitization and loading/empty/error states.
    -   Optional Express API implemented and unit-tested (`backend/server/`, 3/3 tests passing).
-   Phase 7 repo-side secret/dummy checks and rollback docs (`backend/PHASE7_RELEASE_AND_ROLLBACK.md`) complete; live Supabase migration execution and two-user Vercel verification remain to be run against the target project.
