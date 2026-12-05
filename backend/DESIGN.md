# CampusShare Backend --- Data & API Design

## 1. Design Principles

-   Supabase-first, minimal moving parts.
-   Database constraints are the final integrity guard.
-   RLS is the authorization boundary for direct client access.
-   Keep public marketplace data separate from private user data.
-   Prefer explicit, predictable async repository functions.
-   No demo records or fabricated marketplace content.

## 2. Naming and Data Conventions

-   Use lowercase `snake_case` for SQL identifiers.
-   Use UUID primary keys with `gen_random_uuid()` where appropriate.
-   Use `timestamptz` for timestamps and default to `now()`.
-   Use `auth.uid()` for the authenticated user's identity.
-   Prefer `price_paise BIGINT` / `amount_paise BIGINT` for INR amounts.
-   Use check constraints or PostgreSQL enum types for controlled
    values. Check constraints are often easier to evolve.
-   Use `created_at` and `updated_at`; maintain `updated_at` through a
    trigger.

## 3. Suggested Field Contracts

  -----------------------------------------------------------------------
  Table                   Important fields        Design notes
  ----------------------- ----------------------- -----------------------
  profiles                id, name, university,   `id` references
                          major, avatar_url,      `auth.users`; expose
                          created_at, updated_at  public fields
                                                  deliberately

  items                   id, seller_id, title,   seller comes from auth
                          description, category,  identity; images store
                          type, condition,        object paths
                          price_paise,            
                          pickup_location,        
                          images, status,         
                          timestamps              

  wishlist                id, user_id, item_id,   unique
                          created_at              `(user_id, item_id)`

  conversations           id, item_id, buyer_id,  one thread per
                          seller_id, created_at,  buyer/listing if
                          updated_at              desired

  messages                id, conversation_id,    append-only for
                          sender_id, body,        ordinary users
                          is_read, created_at     

  transactions            id, item_id, buyer_id,  records
                          seller_id, type,        agreement/outcome, not
                          amount_paise, status,   payment settlement
                          created_at              

  reviews                 id, transaction_id,     one review per
                          reviewer_id,            reviewer/transaction
                          reviewee_id, rating,    
                          comment, created_at     

  notifications           id, user_id, type,      trusted creation
                          message, is_read,       
                          created_at              
  -----------------------------------------------------------------------

## 4. Listing Validation

-   `title`: required, trimmed, bounded length.
-   `description`: optional or required by product decision; bounded
    length.
-   `category`: one of the supported category labels.
-   `type`: `sell`, `lend`, `donate`, `exchange`.
-   `condition`: define a fixed allowed list in the UI and database.
-   `status`: `active`, `reserved`, `sold`, `completed`, `archived`.
-   `price_paise`: non-negative; required for `sell` if that is the
    product rule; zero/null for `donate`.
-   `images`: array of Storage object paths, not base64 data.
-   `pickup_location`: avoid collecting more precise personal location
    than needed.

## 5. RLS Policy Design Matrix

  -------------------------------------------------------------------------
  Table             Anonymous         Authenticated       Other
                                      owner/participant   authenticated
                                                          user
  ----------------- ----------------- ------------------- -----------------
  profiles          Public fields     Own row read/update Public fields
                    only via safe                         only
                    view                                  

  items             Active rows only  Own rows; owner     Active rows only
                                      writes              

  wishlist          No access         Own rows            No access

  conversations     No access         Participant rows    No access

  messages          No access         Messages in         No access
                                      participant         
                                      conversations       

  transactions      No access         Own participant     No access
                                      rows                

  reviews           Public read only  Create own eligible No write
                    if product        review              
                    permits                               

  notifications     No access         Own rows; update    No access
                                      read state          
  -------------------------------------------------------------------------

**Important:** PostgreSQL RLS policies are row-level. They do not hide
selected columns. Use a view with carefully granted columns or a
separate public profile table if profile data contains private fields.

## 6. API Contracts (Optional Express)

Base path: `/api/v1`

### Response conventions

Success:

``` json
{ "data": {}, "error": null }
```

Failure:

``` json
{ "data": null, "error": { "code": "VALIDATION_ERROR", "message": "Invalid request." } }
```

### Listings

-   `GET /items?q=&category=&type=&condition=&minPrice=&maxPrice=&page=&limit=`
-   `GET /items/:id`
-   `POST /items`
-   `PATCH /items/:id`
-   `DELETE /items/:id`

### Wishlist

-   `GET /wishlist`
-   `POST /wishlist/:itemId`
-   `DELETE /wishlist/:itemId`

### Conversations

-   `GET /conversations`
-   `POST /conversations` with `{ "item_id": "..." }`
-   `GET /conversations/:id/messages?page=&limit=`
-   `POST /conversations/:id/messages` with `{ "body": "..." }`

The server derives buyer/sender/user IDs from the verified session.
Clients must not choose these identity fields.

## 7. Frontend Repository Contract

Refactor `frontend/js/storage.js` into a data-access module. Suggested
async interface:

``` js
export async function getItems(filters = {}) {}
export async function getItemById(itemId) {}
export async function saveItem(item) {}
export async function updateItem(itemId, changes) {}
export async function deleteItem(itemId) {}
export async function getWishlist() {}
export async function toggleWishlist(itemId) {}
export async function getConversations() {}
export async function getMessages(conversationId, pagination = {}) {}
export async function sendMessage(conversationId, body) {}
```

Each function should: - Return a documented result shape. - Throw or
return a structured error consistently. - Never silently fall back to
localStorage. - Avoid exposing service-role credentials. - Accept only
fields the current user is allowed to change.

## 8. Storage Object Path Design

-   Avatar: `avatars/<user-id>/<unique-file-name>`
-   Listing image: `item-images/<user-id>/<unique-file-name>`
-   Store object paths in the database; generate public URLs or signed
    URLs when needed.
-   If buckets are public, understand that object URLs are publicly
    readable. RLS controls upload/update/delete, not public read access.

## 9. Index Recommendations

-   `items(status, created_at DESC)`
-   `items(category, status, created_at DESC)`
-   `items(seller_id, created_at DESC)`
-   `wishlist(user_id, created_at DESC)`
-   `conversations(buyer_id, updated_at DESC)`
-   `conversations(seller_id, updated_at DESC)`
-   `messages(conversation_id, created_at DESC)`
-   `transactions(buyer_id, created_at DESC)`
-   `transactions(seller_id, created_at DESC)`
-   `notifications(user_id, is_read, created_at DESC)`

Add indexes based on real query patterns and verify with query plans as
the dataset grows.
