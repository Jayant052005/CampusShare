# CampusShare Backend — Phase 0 Repository Audit

Audit completed against the live `frontend/` codebase before starting Supabase configuration and schema migrations.

---

## 1. `frontend/js/storage.js` — Object Shapes & Function Signatures

### Storage Keys (`STORAGE_KEYS`)
- `ITEMS`: `"campus_share_items"`
- `WISHLIST`: `"campus_share_wishlist"`
- `CONVERSATIONS`: `"campus_share_conversations"`
- `NOTIFICATIONS`: `"campus_share_notifications"`
- `TRANSACTIONS`: `"campus_share_transactions"`
- `REVIEWS`: `"campus_share_reviews"`
- `CURRENT_USER`: `"campus_share_current_user"`
- `USERS`: `"campus_share_all_users"`
- `SETTINGS`: `"campus_share_settings"`
- `INIT_FLAG`: `"campus_share_v9_clean_zero_dummy"`

### Current Object Shapes

#### Item (`saveItem`)
```js
{
  id: "item_" + Date.now(),
  title,
  category,          // default: "Other"
  type,              // "sell" | "lend" | "donate" | "exchange"
  price,             // number
  priceDisplay,      // formatted INR, "FREE", "Lend • <duration>", or "Exchange"
  originalPrice,     // number
  condition,         // default: "Good"
  description,
  image,             // primary image URL/dataUrl/SVG
  images,            // string[]
  sellerId,          // currentUser.id | "usr_current"
  sellerName,
  sellerUniversity,
  location,          // default: "Campus Center"
  postedDate,        // "Just now"
  status,            // "active" (also "sold", "paused")
  views,             // number (initial: 1)
  favorites,         // number (initial: 0)
  rating,            // "—"
  reviewsCount,      // 0
  verified,          // boolean
  negotiable,        // boolean
  lendDuration,      // string
  deposit,           // number
  exchangeFor,       // string
  isDemo             // false
}
```

#### Conversation & Message (`createOrGetConversation`, `sendChatMessage`)
```js
// Conversation
{
  id: "conv_" + Date.now(),
  itemId,
  itemTitle,
  itemPrice,
  itemStatus,
  itemImage,
  otherUser: { id, name, university, online, avatar },
  lastUpdated,
  messages: [{ id, senderId, text, timestamp, isMe }]
}
```

#### Notification (`addNotification`)
```js
{ id: "notif_" + Date.now(), title, message, date, unread, link, icon }
```

#### User (`getCurrentUser` / `getSupabaseUserFromStorage`)
```js
{ id, name, email, avatar, university }
```

### Exported `window` Function Signatures
- Utilities: `formatINR(amount)`, `getCategoryPlaceholderSvg(category)`, `getUserInitials(name)`, `initStorage()`
- Items: `getItems()`, `getItemById(id)`, `saveItem(itemData)`, `updateItem(id, updates)`, `updateItemStatus(id, newStatus)`, `deleteItem(id)`
- Wishlist: `getWishlist()`, `isWishlisted(itemId)` / `isItemInWishlist(itemId)`, `toggleWishlist(itemId)`
- Messaging: `getConversations()` / `getMessages()`, `getConversationById(convId)`, `sendChatMessage(convId, text)` / `sendMessage(convId, text)`, `createOrGetConversation(itemId, initialText = "")`
- Notifications: `getNotifications()`, `addNotification(title, message, link = "#", icon = "ℹ️")`, `markNotificationsRead()`, `getUnreadNotificationCount()`
- Auth/Users: `getUsers()`, `getSupabaseUserFromStorage()`, `getCurrentUser()`, `setCurrentUser(user)`, `loginUser(email, password)`, `registerUser(userData)`, `logoutUser()`
- Transactions/Reviews: `getTransactions()`, `getReviews()`

---

## 2. `frontend/src/supabaseClient.js` — Auth Client Configuration

- Uses `@supabase/supabase-js` v2 via CDN import map (`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm`).
- Initializes `supabase = createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY)` and attaches `window.supabaseClient = supabase`.
- Registers a global `supabase.auth.onAuthStateChange` listener that syncs `session.user` (`id`, `name`, `email`, `avatar`, `university`) to `setCurrentUser(...)` / `localStorage` (`campus_share_current_user`) and refreshes `initNavbar()` / `initProfilePage()`.
- Cleans OAuth `#access_token` hash from `window.location` after 600ms.
- **Note:** `frontend/index.html` also registers an inline `onAuthStateChange` listener, and `login.html` / `register.html` hardcode `SITE_URL = "https://campusshare-frontend-swart.vercel.app"` for Google OAuth `redirectTo`.

---

## 3. `frontend/js/profile.js` — Avatar Upload Conventions

- Both the profile avatar input (`#profile-avatar-file-input`) and settings avatar input (`#settings-avatar-input`) upload to Supabase Storage bucket **`avatars`**.
- **Current path convention:** `avatar_${user.id}_${Date.now()}.${ext}` (flat filename at bucket root, with `{ upsert: true }`).
- Reads public URL via `supabase.storage.from('avatars').getPublicUrl(uploadData.path)` and persists `avatar_url` and `picture` into `supabase.auth.updateUser({ data: ... })`.
- Falls back to `FileReader` `dataUrl` if Storage upload fails.
- **Phase 3 note:** When enforcing folder-scoped Storage RLS (`first folder segment = auth.uid()`), update upload path to `${user.id}/avatar_${Date.now()}.${ext}`.

---

## 4. UI Files Calling `storage.js` / `localStorage`

### HTML Pages Loading `js/storage.js`
- `frontend/index.html`
- `frontend/html/explore.html`
- `frontend/html/item-details.html`
- `frontend/html/login.html`
- `frontend/html/messages.html`
- `frontend/html/my-listings.html`
- `frontend/html/post-item.html`
- `frontend/html/profile.html`
- `frontend/html/register.html`
- `frontend/html/settings.html`
- `frontend/html/wishlist.html`

### JS Modules Using `storage.js` / `localStorage` Directly
- `frontend/js/storage.js` (core persistence layer)
- `frontend/js/main.js` (navbar, auth state, Supabase `sb-*-auth-token` cleanup on logout)
- `frontend/js/profile.js` (listings dashboard, `updateItemStatus`, avatar upload, `sb-*-auth-token` cleanup)
- `frontend/js/item-details.js` (direct `localStorage.setItem(STORAGE_KEYS.ITEMS, ...)` for view count/fallback)
- `frontend/js/messages.js` (direct `localStorage.setItem(STORAGE_KEYS.CONVERSATIONS, ...)`)
- `frontend/js/post-item.js` (`saveItem` flow)
- `frontend/js/wishlist.js` (`campus_share_notify_wishlist` flag and `STORAGE_KEYS.WISHLIST` clear)
- `frontend/js/marketplace.js` (`getItems`)
- `frontend/src/supabaseClient.js` (`campus_share_current_user` fallback)

---

## 5. UI Listing Values (Verified in `post-item.html`, `explore.html`, `profile.js`)

- **Types:** `"sell"`, `"donate"`, `"lend"`, `"exchange"`
- **Categories:** `"Books"`, `"Notes"`, `"Electronics"`, `"Stationery"`, `"Lab Equipment"`, `"Project Materials"`, `"Hostel Items"`, `"Bags"`, `"Sports"`, `"Other"`
- **Conditions:** `"Brand New"`, `"Like New"`, `"Good"`, `"Fair"`
- **Statuses (actively used in UI):** `"active"`, `"sold"`, `"paused"` *(with `storage.js` comment also noting `"donated"`, `"lent"`)*
- **Lend Durations (`post-item.html`):** `"1 Semester"`, `"Half Semester"`, `"1 Month"`, `"2 Weeks"`, `"Exam Week"` (+ optional numeric `deposit`)
