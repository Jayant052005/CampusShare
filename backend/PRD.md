# CampusShare Backend --- Product Requirements Document

## 1. Product Overview

CampusShare is a peer-to-peer campus marketplace where students can
sell, lend, donate, or exchange educational and campus-related items.
The current application uses Supabase Auth and avatar storage, while
marketplace data is stored in browser `localStorage`. This project moves
persistent marketplace data to Supabase PostgreSQL and Supabase Storage.

**Primary backend:** Supabase (PostgreSQL, Auth, Storage, Row Level
Security, Realtime where useful).\
**Optional extension:** Node.js 20+ and Express for server-only
workflows that should not run in the browser.

## 2. Goals

-   Persist listings, wishlists, conversations, messages, transactions,
    reviews, and notifications in PostgreSQL.
-   Keep existing Supabase email/password and Google OAuth
    authentication.
-   Enforce authorization at the database layer using RLS.
-   Store avatars and listing images in Supabase Storage.
-   Preserve the current frontend experience and migrate
    `frontend/js/storage.js` from synchronous local storage to
    asynchronous backend operations.
-   Use INR (`₹`) for all monetary values.
-   Prevent users from editing or deleting other users' records.

## 3. Out of Scope for Initial Release

-   Payment processing, escrow, refunds, or delivery integrations.
-   Automated identity verification with a university.
-   AI moderation or recommendation systems.
-   A mandatory Express API. The frontend may use Supabase directly when
    RLS is sufficient.

## 4. User Roles

-   **Anonymous visitor:** Can browse active public listings and public
    seller profile fields allowed by policy.
-   **Authenticated student:** Can manage their own profile, create and
    manage their own listings, maintain a wishlist, and participate in
    conversations.
-   **Conversation participant:** Can read and send messages only in
    conversations they belong to.
-   **Listing owner:** Can update or archive their own listing.
-   **Optional administrator/moderator:** Future role for moderation. Do
    not implement client-controlled admin privileges.

## 5. Functional Requirements

### Authentication and Profiles

-   Use Supabase Auth as the identity provider.
-   `profiles.id` must equal `auth.users.id`.
-   Create a profile row when a user signs up, using a database trigger
    or a trusted server workflow.
-   A user can update only their own editable profile fields.
-   Email must come from the authenticated account; do not allow a user
    to change another user's email through the profile table.
-   Expose only fields intended for public display.

### Listings

-   Support listing types: `sell`, `lend`, `donate`, `exchange`.
-   Support categories: Books, Notes, Electronics, Stationery, Lab
    Equipment, Project Materials, Hostel Items, Bags, Sports, Other.
-   Support statuses: `active`, `reserved`, `sold`, `completed`,
    `archived`.
-   Store prices as integer paise (`price_paise`) or a fixed-precision
    numeric column. Prefer integer paise to avoid floating-point
    currency errors; display INR in the UI.
-   Require a price for `sell`; define whether `lend` may have a rental
    amount. `donate` should have zero/no price. `exchange` should
    describe what is requested in return.
-   Active listings are publicly discoverable. Owners can view and
    manage their own inactive listings.
-   Validate title, description, category, condition, image count, and
    price on both frontend and database/API boundaries.

### Wishlist

-   Users can add or remove their own bookmarks.
-   A user may save an item only once.
-   Prevent saving one's own listing if that is the desired product
    rule; otherwise document the decision.

### Conversations and Messages

-   A conversation is associated with one listing and one buyer/seller
    pair.
-   The buyer must not be the seller.
-   Only the buyer and seller can access the conversation and its
    messages.
-   Messages are append-only for ordinary users; users cannot change
    sender identity or conversation membership.
-   Provide pagination and reasonable message-length limits.
-   Use Supabase Realtime only after database authorization has been
    verified.

### Transactions and Reviews

-   Transactions record an agreed outcome; they do not represent payment
    processing.
-   Only the parties involved may view a transaction.
-   A review must reference a completed transaction and be authored by
    one of its participants.
-   Enforce one review per reviewer per transaction and a rating from 1
    to 5.
-   Define which participant may review which other participant before
    enabling reviews.

### Notifications

-   Users can read and mark their own notifications as read.
-   Notification creation should happen through trusted database
    functions, triggers, or server-side code---not by allowing clients
    to create arbitrary notifications for any user.

### Storage

-   Keep the existing `avatars` bucket.
-   Add an `item-images` bucket.
-   Public reads are acceptable only if listing images are intended to
    be public.
-   Upload/delete permissions must be scoped to the authenticated user's
    own folder, such as `<user-id>/<file-name>`.
-   Validate file type and size; do not trust the filename or browser
    MIME type alone.

## 6. Non-Functional Requirements

-   RLS enabled on every exposed table.
-   No service-role key in frontend code or public repositories.
-   Use database constraints and indexes for integrity and common query
    patterns.
-   Paginate listing, conversation, and message queries.
-   Handle network failures and loading states in the UI.
-   Avoid XSS by rendering user-generated content as text, not
    unsanitized HTML.
-   Use environment variables for local development and deployment
    configuration.

## 7. Acceptance Criteria

-   A signed-out visitor can see only active public listings and
    permitted public profile fields.
-   User A cannot read or modify User B's private profile data,
    wishlist, notifications, conversations, or messages.
-   User A cannot create, update, or delete User B's listings.
-   A user cannot send a message to a conversation they do not
    participate in.
-   Duplicate wishlist entries and duplicate conversation pairs for the
    same item are rejected.
-   Images can be uploaded only into the uploader's own folder.
-   Existing login and Google OAuth flows continue to work after
    migration.
-   The frontend no longer relies on `localStorage` as the source of
    truth for shared marketplace data.

## 8. Migration Strategy

1.  Audit the current frontend data shape and helper signatures.
2.  Create schema, constraints, indexes, RLS policies, storage buckets,
    and storage policies in a versioned SQL migration.
3.  Test policies with at least two authenticated test users and an
    anonymous session.
4.  Implement async Supabase repository functions.
5.  Update UI callers to await results and handle errors/loading.
6.  Migrate any user data only if it is real and consented to; do not
    seed fake listings.
7.  Remove legacy marketplace writes to `localStorage` after
    verification.
8.  Deploy and test OAuth redirect URLs for localhost and the production
    Vercel domain.
