# CampusShare Backend --- Development & Security Rules

These rules are mandatory for all backend and frontend integration work.

## 1. General

1.  Supabase is the primary backend; Express is optional.
2.  Preserve the existing frontend structure unless a change is
    required.
3.  Do not add unnecessary frameworks or dependencies.
4.  Do not create fake listings, users, messages, reviews, or
    transactions.
5.  Currency is INR. Store monetary values safely (prefer integer paise)
    and format as rupees in the UI.
6.  All database changes must be committed as ordered SQL migration
    files.

## 2. Secrets and Configuration

-   Frontend may contain only the Supabase project URL and
    publishable/anon key.
-   Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser JavaScript,
    HTML, public repositories, or client environment variables.
-   Commit `.env.example`, never real `.env` files.
-   Add `.env`, `.env.*` (except `.env.example`), and secret files to
    `.gitignore`.
-   Rotate credentials immediately if a secret is exposed.

## 3. Authentication and Authorization

-   Use the Supabase session/JWT as the identity source.
-   Never trust `user_id`, `seller_id`, `sender_id`, or role values
    supplied by the client without checking them against `auth.uid()`.
-   Enable RLS on every exposed table.
-   Deny access by default; add only the policies required by the
    feature.
-   Test policies with anonymous, User A, and User B sessions.
-   Do not implement admin privileges using editable profile metadata.

## 4. Table-Specific Rules

### Profiles

-   A user can insert/update only the row whose `id = auth.uid()`.
-   Do not expose private fields through a public profile query.
-   Since RLS is row-level, use a public view or separate public-profile
    table if column-level privacy is needed.

### Items

-   Public users can select active listings only.
-   Owners may select their own listings regardless of status if the
    product requires it.
-   Only the owner can update or delete their listing.
-   Enforce supported type/category/status values with database
    constraints.
-   Validate price rules for sell/lend/donate/exchange.
-   Do not allow a client to assign a different seller ID.

### Wishlist

-   Users can select, insert, and delete only their own rows.
-   Enforce unique `(user_id, item_id)`.
-   Reject invalid or unavailable item references as appropriate.

### Conversations and Messages

-   Buyer and seller must be different users.
-   Conversation seller must match the listing owner.
-   Only participants can read a conversation or its messages.
-   A sender must be a participant and must equal the authenticated
    user.
-   Ordinary users cannot edit another user's messages or alter
    conversation membership.
-   Add pagination and message-size limits.

### Transactions and Reviews

-   Only transaction participants can read transaction details.
-   Do not treat a transaction row as proof that money was transferred.
-   Validate transaction participants against the item owner.
-   Reviews require a completed transaction, a valid participant
    relationship, a 1--5 rating, and one review per reviewer per
    transaction.

### Notifications

-   Users can read and mark only their own notifications as read.
-   Creation must be trusted (trigger, function, or server), not
    arbitrary client inserts.

## 5. Storage Rules

-   Keep `avatars`; create `item-images`.
-   Public read is permitted only if intended by product requirements.
-   Store files under `<auth.uid()>/<unique-file-name>`.
-   Upload/update/delete policies must verify the first folder segment
    equals `auth.uid()`.
-   Restrict allowed MIME types and file sizes in bucket settings and
    validate server-side where possible.
-   Never accept arbitrary external image URLs as trusted uploaded
    objects.

## 6. API Rules (If Express Is Added)

-   Verify the Supabase access token on every protected route.
-   Derive the user ID from the verified token, not request data.
-   Validate request body, query parameters, and route parameters.
-   Use parameterized database operations; never concatenate user input
    into SQL.
-   Apply rate limits to login-adjacent, messaging, and upload-related
    endpoints as appropriate.
-   Return consistent HTTP status codes and safe error messages.
-   Do not return stack traces, secrets, or raw internal errors in
    production.
-   Configure CORS for explicit localhost and production origins, not
    `*` with credentials.

## 7. Frontend Rules

-   Convert storage functions to async and update every caller to
    `await`.
-   Render user-generated text with `textContent` or safe DOM APIs; do
    not interpolate untrusted strings into `innerHTML`.
-   Show loading, empty, success, and error states.
-   Do not silently use stale localStorage data after backend failures.
-   Do not log access tokens or personal data.
-   Keep OAuth redirect URLs configurable and whitelist them in Supabase
    Auth settings.

## 8. Testing and Review

Before merging a backend change: - Apply migrations to a development
Supabase project. - Confirm RLS is enabled for every exposed table. -
Test anonymous access, owner access, non-owner access, and conversation
participant access. - Test invalid enum values, negative prices,
duplicate wishlist entries, and unauthorized writes. - Test file upload
and deletion across two users. - Confirm no service-role key appears in
frontend build output or Git history. - Run the app in a clean browser
session and verify login, logout, listing CRUD, wishlist, and messaging.
