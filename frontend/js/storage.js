/* ==========================================================================
   CampusShare - Async Supabase Data Repository & Utilities
   - Currency: Indian Rupees (₹ INR) stored in integer paise in PostgreSQL
   - Storage: Object paths stored in `items.images`, resolved via `item-images`
   - No silent localStorage fallback on Supabase errors
   ========================================================================== */

const STORAGE_KEYS = {
  CONVERSATIONS: "campus_share_conversations",
  CURRENT_USER: "campus_share_current_user",
  SETTINGS: "campus_share_settings"
};

const ITEM_IMAGES_BUCKET = "item-images";
const BACKEND_API_URL = (typeof window !== "undefined" && window.CAMPUSSHARE_API_URL)
  ? window.CAMPUSSHARE_API_URL
  : "https://campusshare-i63w.onrender.com/api/v1";

async function apiRequest(path, options = {}) {
  const sb = await getSupabaseClient();
  const { data: sessionData } = await sb.auth.getSession();
  const accessToken = sessionData?.session?.access_token || null;

  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${BACKEND_API_URL}${path}`, {
    ...options,
    headers
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || json?.error) {
    const msg = json?.error?.message || `Backend request failed (${res.status})`;
    throw new Error(msg);
  }
  return json?.data;
}

async function checkBackendHealth() {
  try {
    return await apiRequest("/health", { method: "GET" });
  } catch (e) {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 0. CORE HELPERS & SECURITY UTILITIES
// ─────────────────────────────────────────────────────────────────────────────
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatINR(amount) {
  if (amount === undefined || amount === null || amount === "" || isNaN(amount)) {
    return "₹ —";
  }
  const num = Math.round(Number(amount));
  if (num === 0) return "FREE";
  return "₹" + num.toLocaleString("en-IN");
}

function formatRelativeDate(isoString) {
  if (!isoString) return "Recent";
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "Recent";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function getCategoryPlaceholderSvg(category) {
  const iconMap = {
    Books: "📚",
    Notes: "📝",
    Electronics: "💻",
    Stationery: "📐",
    "Lab Equipment": "🧪",
    "Project Materials": "⚙️",
    "Hostel Items": "🛋️",
    Bags: "🎒",
    Sports: "🚲",
    Other: "📦"
  };
  const icon = iconMap[category] || "📦";
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='400' viewBox='0 0 600 400'%3E%3Crect width='600' height='400' fill='%23F1F5F9'/%3E%3Ccircle cx='300' cy='180' r='60' fill='%23E2E8F0'/%3E%3Ctext x='300' y='200' font-size='48' text-anchor='middle' font-family='sans-serif'%3E${encodeURIComponent(icon)}%3C/text%3E%3Ctext x='300' y='270' font-size='18' font-weight='600' fill='%2364748B' text-anchor='middle' font-family='sans-serif'%3E${encodeURIComponent(category || "Campus Item")}%3C/text%3E%3C/svg%3E`;
}

async function getSupabaseClient() {
  if (typeof window !== "undefined" && window.supabaseClient) {
    return window.supabaseClient;
  }
  for (let i = 0; i < 80; i++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    if (typeof window !== "undefined" && window.supabaseClient) {
      return window.supabaseClient;
    }
  }
  throw new Error("Supabase client is not initialized.");
}

async function getAuthenticatedAuthUser() {
  const sb = await getSupabaseClient();
  const { data, error } = await sb.auth.getUser();
  if (error || !data?.user) return null;
  return data.user;
}

function resolveItemImageUrl(sb, pathOrUrl, category) {
  if (!pathOrUrl) return getCategoryPlaceholderSvg(category);
  if (
    pathOrUrl.startsWith("http://") ||
    pathOrUrl.startsWith("https://") ||
    pathOrUrl.startsWith("data:")
  ) {
    return pathOrUrl;
  }
  const { data } = sb.storage.from(ITEM_IMAGES_BUCKET).getPublicUrl(pathOrUrl);
  return data?.publicUrl || getCategoryPlaceholderSvg(category);
}

function mapDbItemToUi(sb, row) {
  const seller = row.seller || {};
  const type = (row.type || "sell").toLowerCase();
  const priceRupees = row.price_paise !== null && row.price_paise !== undefined
    ? Math.round(Number(row.price_paise) / 100)
    : 0;
  const origRupees = row.original_price_paise !== null && row.original_price_paise !== undefined
    ? Math.round(Number(row.original_price_paise) / 100)
    : 0;
  const depositRupees = row.deposit_paise !== null && row.deposit_paise !== undefined
    ? Math.round(Number(row.deposit_paise) / 100)
    : 0;

  let priceDisplay = formatINR(priceRupees);
  if (type === "donate") {
    priceDisplay = "FREE";
  } else if (type === "lend") {
    priceDisplay = row.lend_duration ? `Lend • ${row.lend_duration}` : "Lend";
  } else if (type === "exchange") {
    priceDisplay = "Exchange";
  }

  const rawPaths = Array.isArray(row.images) ? row.images : [];
  const resolvedImages = rawPaths.length > 0
    ? rawPaths.map(p => resolveItemImageUrl(sb, p, row.category))
    : [getCategoryPlaceholderSvg(row.category)];

  return {
    id: row.id,
    title: row.title,
    category: row.category || "Other",
    type,
    price: priceRupees,
    priceDisplay,
    originalPrice: origRupees,
    condition: row.condition || "Good",
    description: row.description || "",
    image: resolvedImages[0],
    images: resolvedImages,
    imagePaths: rawPaths,
    sellerId: row.seller_id,
    sellerName: seller.name || "Campus Student",
    sellerUniversity: seller.university || "Campus Community",
    sellerAvatar: seller.avatar_url || "",
    verified: Boolean(seller.verified),
    location: row.pickup_location || "Campus Center",
    postedDate: formatRelativeDate(row.created_at),
    createdAt: row.created_at,
    status: row.status || "active",
    views: row.views_count || 0,
    favorites: 0,
    rating: "—",
    reviewsCount: 0,
    negotiable: Boolean(row.negotiable),
    lendDuration: row.lend_duration || "",
    deposit: depositRupees,
    exchangeFor: row.exchange_for || ""
  };
}

function dataUrlToBlob(dataUrl) {
  const parts = dataUrl.split(",");
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const bstr = atob(parts[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}

async function uploadItemImages(sb, userId, photos = [], photoFilesMap = null) {
  const storedPaths = [];
  for (let i = 0; i < photos.length; i++) {
    const entry = photos[i];
    if (!entry) continue;

    // Skip inline SVG category placeholders; DB stores empty array and UI renders fallback
    if (typeof entry === "string" && entry.startsWith("data:image/svg+xml")) {
      continue;
    }

    // Already a storage object path or external URL
    if (typeof entry === "string" && !entry.startsWith("data:")) {
      storedPaths.push(entry);
      continue;
    }

    let fileOrBlob = null;
    let ext = "png";
    if (entry instanceof File || entry instanceof Blob) {
      fileOrBlob = entry;
      const nameExt = entry.name ? entry.name.split(".").pop() : "";
      ext = nameExt || (entry.type ? entry.type.split("/")[1] : "png") || "png";
    } else if (typeof entry === "string" && entry.startsWith("data:")) {
      if (photoFilesMap && typeof photoFilesMap.get === "function" && photoFilesMap.has(entry)) {
        fileOrBlob = photoFilesMap.get(entry);
        const nameExt = fileOrBlob.name ? fileOrBlob.name.split(".").pop() : "";
        ext = nameExt || "png";
      } else {
        fileOrBlob = dataUrlToBlob(entry);
        ext = (fileOrBlob.type && fileOrBlob.type.split("/")[1]) || "png";
      }
    }

    if (!fileOrBlob) continue;
    const safeExt = ext.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "png";
    const objectPath = `${userId}/${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

    const { data, error } = await sb.storage
      .from(ITEM_IMAGES_BUCKET)
      .upload(objectPath, fileOrBlob, { upsert: false });

    if (error) {
      throw new Error(`Image upload failed: ${error.message}`);
    }
    if (data?.path) {
      storedPaths.push(data.path);
    }
  }
  return storedPaths;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. LISTINGS DATA ACCESS (Supabase PostgreSQL + `item-images` Storage)
// ─────────────────────────────────────────────────────────────────────────────
async function getItems(filters = {}) {
  const sb = await getSupabaseClient();
  let query = sb
    .from("items")
    .select(`
      id, seller_id, title, description, category, type, condition,
      price_paise, original_price_paise, negotiable, lend_duration,
      deposit_paise, exchange_for, pickup_location, images, status,
      views_count, created_at, updated_at,
      seller:public_profiles!seller_id (id, name, university, avatar_url, verified)
    `)
    .order("created_at", { ascending: false });

  if (!filters.includeOwnInactive) {
    query = query.eq("status", "active");
  }
  if (filters.sellerId) {
    query = query.eq("seller_id", filters.sellerId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to load listings: ${error.message}`);
  }
  return (data || []).map(row => mapDbItemToUi(sb, row));
}

async function getItemById(id) {
  if (!id) return null;
  const sb = await getSupabaseClient();
  const { data, error } = await sb
    .from("items")
    .select(`
      id, seller_id, title, description, category, type, condition,
      price_paise, original_price_paise, negotiable, lend_duration,
      deposit_paise, exchange_for, pickup_location, images, status,
      views_count, created_at, updated_at,
      seller:public_profiles!seller_id (id, name, university, avatar_url, verified)
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load listing: ${error.message}`);
  }
  return data ? mapDbItemToUi(sb, data) : null;
}

async function saveItem(itemData) {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) {
    throw new Error("Please sign in to publish a listing.");
  }

  const type = (itemData.type || "sell").toLowerCase();
  const priceRupees = parseFloat(itemData.price) || 0;
  const origRupees = parseFloat(itemData.originalPrice) || 0;
  const depositRupees = parseFloat(itemData.deposit) || 0;

  const rawPhotos = Array.isArray(itemData.images) && itemData.images.length > 0
    ? itemData.images
    : (itemData.image ? [itemData.image] : []);

  const imagePaths = await uploadItemImages(sb, authUser.id, rawPhotos, itemData.photoFilesMap);

  const payload = {
    title: String(itemData.title || "").trim(),
    description: String(itemData.description || "").trim(),
    category: itemData.category || "Other",
    type,
    condition: itemData.condition || "Good",
    price_paise: type === "donate" ? 0 : Math.round(priceRupees * 100),
    original_price_paise: origRupees > 0 ? Math.round(origRupees * 100) : null,
    negotiable: Boolean(itemData.negotiable),
    lend_duration: type === "lend" ? (itemData.lendDuration || null) : null,
    deposit_paise: type === "lend" && depositRupees > 0 ? Math.round(depositRupees * 100) : null,
    exchange_for: type === "exchange" ? (String(itemData.exchangeFor || "").trim() || null) : null,
    pickup_location: String(itemData.location || "Campus Center").trim(),
    images: imagePaths
  };

  const data = await apiRequest("/items", {
    method: "POST",
    body: JSON.stringify(payload)
  });

  document.dispatchEvent(new CustomEvent("notificationsUpdated"));
  return mapDbItemToUi(sb, {
    ...data,
    seller: {
      id: authUser.id,
      name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split("@")[0] || "Student",
      university: authUser.user_metadata?.university || "Campus Community",
      avatar_url: authUser.user_metadata?.avatar_url || "",
      verified: false
    }
  });
}

async function updateItem(id, updates) {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) throw new Error("Please sign in to update listings.");

  const dbUpdates = {};
  if (updates.title !== undefined) dbUpdates.title = String(updates.title).trim();
  if (updates.description !== undefined) dbUpdates.description = String(updates.description).trim();
  if (updates.status !== undefined) dbUpdates.status = updates.status;

  const data = await apiRequest(`/items/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(dbUpdates)
  });
  return data ? mapDbItemToUi(sb, data) : null;
}

async function updateItemStatus(id, newStatus) {
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) throw new Error("Please sign in to update listing status.");

  await apiRequest(`/items/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status: newStatus })
  });
  return true;
}

async function deleteItem(id) {
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) throw new Error("Please sign in to delete listings.");

  await apiRequest(`/items/${encodeURIComponent(id)}`, {
    method: "DELETE"
  });
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. WISHLIST ACCESS (Supabase PostgreSQL)
// ─────────────────────────────────────────────────────────────────────────────
async function getWishlist() {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) return [];

  const { data, error } = await sb
    .from("wishlist")
    .select("item_id")
    .eq("user_id", authUser.id);

  if (error) {
    throw new Error(`Failed to load wishlist: ${error.message}`);
  }
  return (data || []).map(row => String(row.item_id));
}

async function isWishlisted(itemId) {
  const list = await getWishlist();
  return list.includes(String(itemId));
}

const isItemInWishlist = isWishlisted;

async function toggleWishlist(itemId) {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) {
    throw new Error("Please sign in to save items to your wishlist.");
  }

  const sId = String(itemId);
  const { data: existing, error: checkErr } = await sb
    .from("wishlist")
    .select("id")
    .eq("user_id", authUser.id)
    .eq("item_id", sId)
    .maybeSingle();

  if (checkErr) {
    throw new Error(`Failed to check wishlist: ${checkErr.message}`);
  }

  let isAdded = false;
  if (existing?.id) {
    const { error: delErr } = await sb
      .from("wishlist")
      .delete()
      .eq("id", existing.id)
      .eq("user_id", authUser.id);
    if (delErr) throw new Error(`Failed to remove from wishlist: ${delErr.message}`);
  } else {
    const { error: insErr } = await sb
      .from("wishlist")
      .insert({ user_id: authUser.id, item_id: sId });
    if (insErr) throw new Error(`Failed to save to wishlist: ${insErr.message}`);
    isAdded = true;
  }

  const updated = await getWishlist();
  document.dispatchEvent(new CustomEvent("wishlistUpdated", {
    detail: { itemId: sId, added: isAdded, count: updated.length }
  }));

  return isAdded;
}

async function clearWishlist() {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) throw new Error("Please sign in to clear your wishlist.");

  const { error } = await sb
    .from("wishlist")
    .delete()
    .eq("user_id", authUser.id);

  if (error) {
    throw new Error(`Failed to clear wishlist: ${error.message}`);
  }

  document.dispatchEvent(new CustomEvent("wishlistUpdated", {
    detail: { itemId: null, added: false, count: 0 }
  }));
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. NOTIFICATIONS SYSTEM (Supabase PostgreSQL)
// ─────────────────────────────────────────────────────────────────────────────
async function getNotifications() {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) return [];

  const { data, error } = await sb
    .from("notifications")
    .select("id, type, title, message, link, is_read, created_at")
    .eq("user_id", authUser.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    throw new Error(`Failed to load notifications: ${error.message}`);
  }

  return (data || []).map(n => ({
    id: n.id,
    title: n.title,
    message: n.message,
    date: formatRelativeDate(n.created_at),
    unread: !n.is_read,
    link: n.link || "#",
    icon: n.type === "listing" ? "📦" : (n.type === "message" ? "💬" : "ℹ️")
  }));
}

async function markNotificationsRead() {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) return;

  const { error } = await sb
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", authUser.id)
    .eq("is_read", false);

  if (error) {
    throw new Error(`Failed to mark notifications read: ${error.message}`);
  }
  document.dispatchEvent(new CustomEvent("notificationsUpdated"));
}

async function getUnreadNotificationCount() {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) return 0;

  const { count, error } = await sb
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", authUser.id)
    .eq("is_read", false);

  if (error) return 0;
  return count || 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. MESSAGING (Phase 5: Supabase Conversations, Paginated Messages & Realtime)
// ─────────────────────────────────────────────────────────────────────────────
function formatMessageTime(isoString) {
  if (!isoString) return "Just now";
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "Just now";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function mapDbMessageToUi(row, currentUserId) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    text: row.body,
    timestamp: formatMessageTime(row.created_at),
    createdAt: row.created_at,
    isRead: Boolean(row.is_read),
    isMe: currentUserId ? String(row.sender_id) === String(currentUserId) : false
  };
}

async function getConversations() {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) return [];

  const { data, error } = await sb
    .from("conversations")
    .select(`
      id, item_id, buyer_id, seller_id, created_at, updated_at,
      item:items (id, title, price_paise, type, category, images, status),
      buyer:public_profiles!buyer_id (id, name, university, avatar_url),
      seller:public_profiles!seller_id (id, name, university, avatar_url)
    `)
    .or(`buyer_id.eq.${authUser.id},seller_id.eq.${authUser.id}`)
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to load conversations: ${error.message}`);
  }

  return (data || []).map(c => {
    const isBuyer = String(c.buyer_id) === String(authUser.id);
    const peer = isBuyer ? (c.seller || {}) : (c.buyer || {});
    const item = c.item || {};
    const firstImg = Array.isArray(item.images) && item.images.length > 0
      ? resolveItemImageUrl(sb, item.images[0], item.category)
      : getCategoryPlaceholderSvg(item.category || "Other");

    const itemPrice = item.price_paise !== null && item.price_paise !== undefined
      ? Math.round(Number(item.price_paise) / 100)
      : 0;

    return {
      id: c.id,
      itemId: c.item_id,
      itemTitle: item.title || "Campus Listing",
      itemPrice,
      itemStatus: item.type === "exchange"
        ? "Negotiating campus exchange"
        : (item.type === "lend" ? "Requesting borrow" : (item.type === "donate" ? "Requesting donation" : "Inquiring about item")),
      itemImage: firstImg,
      buyerId: c.buyer_id,
      sellerId: c.seller_id,
      otherUser: {
        id: peer.id || (isBuyer ? c.seller_id : c.buyer_id),
        name: peer.name || "Campus Student",
        university: peer.university || "Campus Community",
        online: true,
        avatar: peer.avatar_url || ""
      },
      lastUpdated: formatRelativeDate(c.updated_at),
      updatedAt: c.updated_at,
      messages: []
    };
  });
}

async function getConversationById(convId) {
  if (!convId) return null;
  const convs = await getConversations();
  return convs.find(c => String(c.id) === String(convId)) || null;
}

async function getMessages(conversationId, { limit = 30, before = null } = {}) {
  if (!conversationId) return { messages: [], hasMore: false };
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) return { messages: [], hasMore: false };

  let query = sb
    .from("messages")
    .select("id, conversation_id, sender_id, body, is_read, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit + 1);

  if (before) {
    query = query.lt("created_at", before);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to load messages: ${error.message}`);
  }

  const rows = data || [];
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const chronological = pageRows.reverse().map(r => mapDbMessageToUi(r, authUser.id));

  return { messages: chronological, hasMore };
}

async function sendChatMessage(convId, text) {
  const trimmed = String(text || "").trim();
  if (!convId || !trimmed) return null;

  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) {
    throw new Error("Please sign in to send messages.");
  }

  const { data, error } = await sb
    .from("messages")
    .insert({
      conversation_id: convId,
      sender_id: authUser.id,
      body: trimmed
    })
    .select("id, conversation_id, sender_id, body, is_read, created_at")
    .single();

  if (error) {
    throw new Error(`Failed to send message: ${error.message}`);
  }

  return mapDbMessageToUi(data, authUser.id);
}

async function markConversationMessagesRead(convId) {
  if (!convId) return;
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) return;

  await sb
    .from("messages")
    .update({ is_read: true })
    .eq("conversation_id", convId)
    .neq("sender_id", authUser.id)
    .eq("is_read", false);
}

async function createOrGetConversation(itemId, initialText = "") {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) {
    throw new Error("Please sign in to message the seller.");
  }

  const item = await getItemById(itemId);
  if (!item) {
    throw new Error("Listing not found.");
  }
  if (String(item.sellerId) === String(authUser.id)) {
    throw new Error("You cannot start a conversation on your own listing.");
  }

  const { data: existing, error: findErr } = await sb
    .from("conversations")
    .select("id")
    .eq("item_id", item.id)
    .eq("buyer_id", authUser.id)
    .maybeSingle();

  if (findErr) {
    throw new Error(`Failed to lookup conversation: ${findErr.message}`);
  }

  let convId = existing?.id || null;
  if (!convId) {
    const { data: inserted, error: insErr } = await sb
      .from("conversations")
      .insert({
        item_id: item.id,
        buyer_id: authUser.id,
        seller_id: item.sellerId
      })
      .select("id")
      .single();

    if (insErr) {
      throw new Error(`Failed to start conversation: ${insErr.message}`);
    }
    convId = inserted.id;
  }

  if (initialText && initialText.trim()) {
    await sendChatMessage(convId, initialText.trim());
  }

  return await getConversationById(convId);
}

function subscribeToConversationMessages(convId, onNewMessage) {
  if (!convId || typeof window === "undefined" || !window.supabaseClient) {
    return () => {};
  }
  const sb = window.supabaseClient;
  const currentUser = getCurrentUser();
  const channel = sb
    .channel(`messages:${convId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `conversation_id=eq.${convId}`
      },
      payload => {
        if (payload?.new && typeof onNewMessage === "function") {
          onNewMessage(mapDbMessageToUi(payload.new, currentUser?.id));
        }
      }
    )
    .subscribe();

  return () => {
    try {
      sb.removeChannel(channel);
    } catch (e) {}
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. USER SESSION CACHE & TRANSACTIONS / REVIEWS
// ─────────────────────────────────────────────────────────────────────────────
function getSupabaseUserFromStorage() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const user = parsed?.user || parsed?.currentSession?.user;
        if (user && user.id) {
          const meta = user.user_metadata || {};
          return {
            id: user.id,
            name: meta.full_name || meta.name || user.email?.split("@")[0] || "Student",
            email: user.email || "",
            avatar: meta.avatar_url || meta.picture || "",
            university: meta.university || "Campus Member"
          };
        }
      }
    }
  } catch (err) {}
  return null;
}

function getCurrentUser() {
  const storedUser = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
  if (storedUser) {
    try {
      const parsed = JSON.parse(storedUser);
      if (parsed && parsed.id && parsed.id !== "usr_current") {
        return parsed;
      }
    } catch (e) {}
  }
  const sbUser = getSupabaseUserFromStorage();
  if (sbUser) {
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(sbUser));
    return sbUser;
  }
  return null;
}

function setCurrentUser(user) {
  if (user) {
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
  }
  document.dispatchEvent(new CustomEvent("userAuthChanged", { detail: { user } }));
}

async function getTransactions() {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) return [];

  const { data, error } = await sb
    .from("transactions")
    .select("*")
    .or(`buyer_id.eq.${authUser.id},seller_id.eq.${authUser.id}`)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to load transactions: ${error.message}`);
  }
  return data || [];
}

async function createTransaction({ itemId, type, amountRupees = 0 }) {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) throw new Error("Please sign in to create a transaction.");

  const item = await getItemById(itemId);
  if (!item) throw new Error("Listing not found.");

  const { data, error } = await sb
    .from("transactions")
    .insert({
      item_id: item.id,
      buyer_id: authUser.id,
      seller_id: item.sellerId,
      type: type || item.type,
      amount_paise: Math.max(0, Math.round(Number(amountRupees) * 100)),
      status: "pending"
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(`Failed to create transaction: ${error.message}`);
  }
  return data;
}

async function completeTransaction(transactionId) {
  const data = await apiRequest(`/transactions/${encodeURIComponent(transactionId)}/complete`, {
    method: "POST"
  });
  document.dispatchEvent(new CustomEvent("notificationsUpdated"));
  return data;
}

async function submitReview({ transactionId, revieweeId, rating, comment = "" }) {
  const sb = await getSupabaseClient();
  const authUser = await getAuthenticatedAuthUser();
  if (!authUser) throw new Error("Please sign in to submit a review.");

  const { data, error } = await sb
    .from("reviews")
    .insert({
      transaction_id: transactionId,
      reviewer_id: authUser.id,
      reviewee_id: revieweeId,
      rating: Number(rating),
      comment: String(comment || "").trim()
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(`Failed to submit review: ${error.message}`);
  }
  return data;
}

async function getReviews(userId = null) {
  const sb = await getSupabaseClient();
  let query = sb
    .from("reviews")
    .select("*")
    .order("created_at", { ascending: false });

  if (userId) {
    query = query.eq("reviewee_id", userId);
  }
  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to load reviews: ${error.message}`);
  }
  return data || [];
}

function logoutUser() {
  setCurrentUser(null);
}

function getUserInitials(name) {
  if (!name) return "CS";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

// Global exports on window object for cross-script compatibility
if (typeof window !== "undefined") {
  window.CAMPUSSHARE_API_URL = BACKEND_API_URL;
  window.checkBackendHealth = checkBackendHealth;
  window.STORAGE_KEYS = STORAGE_KEYS;
  window.escapeHtml = escapeHtml;
  window.formatINR = formatINR;
  window.getCategoryPlaceholderSvg = getCategoryPlaceholderSvg;
  window.getUserInitials = getUserInitials;
  window.getItems = getItems;
  window.getItemById = getItemById;
  window.saveItem = saveItem;
  window.updateItem = updateItem;
  window.deleteItem = deleteItem;
  window.updateItemStatus = updateItemStatus;
  window.getWishlist = getWishlist;
  window.isWishlisted = isWishlisted;
  window.isItemInWishlist = isItemInWishlist;
  window.toggleWishlist = toggleWishlist;
  window.clearWishlist = clearWishlist;
  window.getConversations = getConversations;
  window.getConversationById = getConversationById;
  window.getMessages = getMessages;
  window.sendChatMessage = sendChatMessage;
  window.sendMessage = sendChatMessage;
  window.createOrGetConversation = createOrGetConversation;
  window.markConversationMessagesRead = markConversationMessagesRead;
  window.subscribeToConversationMessages = subscribeToConversationMessages;
  window.getNotifications = getNotifications;
  window.markNotificationsRead = markNotificationsRead;
  window.getUnreadNotificationCount = getUnreadNotificationCount;
  window.getCurrentUser = getCurrentUser;
  window.setCurrentUser = setCurrentUser;
  window.logoutUser = logoutUser;
  window.getTransactions = getTransactions;
  window.createTransaction = createTransaction;
  window.completeTransaction = completeTransaction;
  window.getReviews = getReviews;
  window.submitReview = submitReview;
}
