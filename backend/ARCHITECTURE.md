# CampusShare Backend --- Architecture

## 1. Architecture Decision

Use **Supabase as the primary backend**. The browser communicates with
Supabase using the publishable/anon key and the signed-in user's
session. PostgreSQL RLS is the authorization boundary.

Add Express only when a requirement genuinely needs trusted server
execution, external integrations, complex workflows, or secrets that
must never reach the browser. Do not build an Express proxy for ordinary
CRUD that Supabase RLS can safely handle.

## 2. High-Level Architecture

``` text
Browser (HTML/CSS/JS)
  ├── Supabase Auth (email/password, Google OAuth)
  ├── Supabase JS client (publishable/anon key + user JWT)
  │     ├── PostgreSQL tables + RLS
  │     ├── Supabase Storage (avatars, item-images)
  │     └── Supabase Realtime (optional, authorized channels)
  └── Optional Express API
        ├── Verifies user access token
        ├── Applies server-side validation/business rules
        └── Uses service role only for narrowly scoped trusted operations
```

## 3. Data Model

### `profiles`

-   `id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
-   `name`, `university`, `major`, `avatar_url`
-   `created_at`, `updated_at`
-   Keep email sourced from Auth or synchronize it via a trusted trigger
    if the UI needs it. Avoid a second editable email source.

### `items`

-   `id UUID PRIMARY KEY`
-   `seller_id UUID REFERENCES profiles(id)`
-   `title`, `description`, `category`, `type`, `condition`
-   `price_paise BIGINT NULL` (or a carefully constrained
    `NUMERIC(12,2)`)
-   `pickup_location`, `images TEXT[]`
-   `status`, `created_at`, `updated_at`
-   Add checks for supported enums and valid price/type combinations.

### `wishlist`

-   `id UUID PRIMARY KEY`
-   `user_id`, `item_id`, `created_at`
-   Unique constraint on `(user_id, item_id)`.

### `conversations`

-   `id UUID PRIMARY KEY`
-   `item_id`, `buyer_id`, `seller_id`, `created_at`, `updated_at`
-   Check `buyer_id <> seller_id`.
-   Unique constraint on `(item_id, buyer_id)` if one buyer should have
    only one thread per listing.
-   Ensure `seller_id` matches the listing's `seller_id` using a trigger
    or trusted creation function; a simple FK cannot enforce this
    cross-table equality.

### `messages`

-   `id UUID PRIMARY KEY`
-   `conversation_id`, `sender_id`, `body`, `is_read`, `created_at`
-   Sender must be a participant. Prefer setting
    `sender_id = auth.uid()` in a trusted insert policy/function rather
    than accepting arbitrary sender IDs.
-   Index `(conversation_id, created_at)`.

### `transactions`

-   `id UUID PRIMARY KEY`
-   `item_id`, `buyer_id`, `seller_id`, `type`, `amount_paise`,
    `status`, `created_at`
-   Check buyer and seller differ; constrain type/status/amount.
-   Transactions should be created or finalized through a trusted
    workflow if status changes affect listing state.

### `reviews`

-   `id UUID PRIMARY KEY`
-   `transaction_id`, `reviewer_id`, `reviewee_id`, `rating`, `comment`,
    `created_at`
-   Check rating between 1 and 5.
-   Unique `(transaction_id, reviewer_id)`.
-   Validate reviewer/reviewee membership and transaction completion in
    a trigger or trusted function.

### `notifications`

-   `id UUID PRIMARY KEY`
-   `user_id`, `type`, `message`, `is_read`, `created_at`
-   Client can read/update its own notification read state; creation
    should be trusted.

## 4. Relationships

-   `auth.users` 1---1 `profiles`
-   `profiles` 1---many `items` as seller
-   `profiles` 1---many `wishlist`
-   `items` 1---many `wishlist`
-   `items` 1---many `conversations`
-   `conversations` 1---many `messages`
-   `items` 1---many `transactions`
-   `transactions` 1---many `reviews` (normally one per participant)
-   `profiles` 1---many `notifications`

## 5. Security Architecture

-   Enable RLS on every table exposed through Supabase's Data API.
-   Policies must use `auth.uid()` and verify row relationships, not
    just trust client-supplied IDs.
-   Public item reads should be limited to `status = 'active'`; owners
    may need a separate policy to read their own inactive listings.
-   Profile policies should expose only fields intended for public use.
    PostgreSQL RLS is row-level, not column-level; use a restricted view
    or separate public profile table if private fields are stored.
-   Conversations and messages require participant checks through the
    parent conversation.
-   Storage policies must validate bucket and first folder segment
    against `auth.uid()`.
-   Never put `service_role` credentials in frontend code. Service role
    bypasses RLS and must remain server-side.

## 6. API Strategy

### Preferred: Direct Supabase

Use direct Supabase calls for profiles, listings, wishlist,
conversations, messages, and notifications when policies fully express
the rules.

### Optional Express API

Use Express for: - Trusted transaction completion workflows. -
Moderation actions. - External notification/email integrations. -
Rate-limited operations or integrations requiring private secrets.

Suggested routes: - `GET /api/v1/health` - `GET /api/v1/items` -
`GET /api/v1/items/:id` - `POST /api/v1/items` -
`PATCH /api/v1/items/:id` - `DELETE /api/v1/items/:id` -
`GET /api/v1/wishlist` - `POST /api/v1/wishlist/:itemId` -
`DELETE /api/v1/wishlist/:itemId` - `GET /api/v1/conversations` -
`POST /api/v1/conversations` -
`GET /api/v1/conversations/:id/messages` -
`POST /api/v1/conversations/:id/messages`

For protected routes, verify the bearer access token with Supabase Auth
(`getUser(token)` or equivalent). Do not trust a user ID supplied in
request JSON. Use the verified user identity. Prefer the user's scoped
JWT client for normal data operations; use service role only for
narrowly defined server tasks.

## 7. Frontend Integration

-   Keep Supabase client initialization in
    `frontend/src/supabaseClient.js`.
-   Refactor `frontend/js/storage.js` into async data-access functions.
-   Preserve conceptual function names where practical (`getItems`,
    `saveItem`, `toggleWishlist`) but update callers to use `await`.
-   Return consistent results and surface errors; do not silently fall
    back to local storage.
-   Keep Auth session handling separate from marketplace data access.

## 8. Suggested Backend Directory

``` text
backend/
├── README.md
├── .env.example
├── supabase/
│   ├── migrations/
│   │   ├── 0001_create_core_tables.sql
│   │   ├── 0002_enable_rls_and_policies.sql
│   │   ├── 0003_storage_policies.sql
│   │   └── 0004_indexes_and_constraints.sql
│   └── seed.sql                 # optional; development-only, no fake production data
└── server/                      # optional Express service
    ├── src/
    │   ├── config/
    │   ├── middleware/
    │   ├── routes/
    │   ├── services/
    │   └── app.js
    ├── package.json
    └── .env.example
```

## 9. Data Flow Examples

**Create listing:** signed-in user submits form → validate fields →
insert with `seller_id = auth.uid()` enforced by policy/default or
trusted function → database stores row → UI refreshes listing.

**Send message:** signed-in user selects a listing → create/fetch
conversation through a safe function → insert message with sender bound
to current user → RLS verifies participant → optional realtime update
reaches authorized participants.

**Upload image:** client uploads to
`item-images/<auth.uid()>/<unique-file-name>` → Storage policy checks
folder ownership → save returned object path in the listing record.
