/* ==========================================================================
   CampusShare - Unified Messaging & Campus Peer Chat System
   Backed by Supabase `conversations`, paginated `messages`, and Realtime.
   ========================================================================== */

document.addEventListener("DOMContentLoaded", async function() {
  const container = document.getElementById("cs-msg-container");
  const convListContainer = document.getElementById("cs-conv-list");
  const chatPane = document.getElementById("cs-chat-pane");
  const searchInput = document.getElementById("cs-msg-search");

  if (!convListContainer || !chatPane) return;

  const esc = typeof escapeHtml === "function" ? escapeHtml : (v => String(v || ""));

  let conversations = [];
  let activeConvId = null;
  let activeMessages = [];
  let hasMoreMessages = false;
  let searchQuery = "";
  let unsubscribeRealtime = null;

  convListContainer.innerHTML = `
    <div style="padding: 36px 20px; text-align: center; color: var(--secondary-text);">
      <div style="font-size: 2rem; margin-bottom: 8px;">⏳</div>
      <div style="font-weight: 600;">Loading conversations...</div>
    </div>
  `;

  try {
    conversations = await getConversations();

    const urlParams = new URLSearchParams(window.location.search);
    const targetConvParam = urlParams.get("conv");
    const targetItemParam = urlParams.get("item") || urlParams.get("id");

    if (targetConvParam) {
      const found = conversations.find(c => String(c.id) === String(targetConvParam));
      if (found) activeConvId = found.id;
    } else if (targetItemParam) {
      const existingOrNew = await createOrGetConversation(targetItemParam);
      if (existingOrNew) {
        conversations = await getConversations();
        activeConvId = existingOrNew.id;
      }
    }

    if (!activeConvId && conversations.length > 0) {
      activeConvId = conversations[0].id;
    }
  } catch (err) {
    console.error("Messaging init error:", err);
    convListContainer.innerHTML = `
      <div style="padding: 36px 20px; text-align: center; color: var(--danger, #EF4444);">
        <div style="font-size: 2rem; margin-bottom: 8px;">⚠️</div>
        <div style="font-weight: 700; margin-bottom: 4px;">Could not load messages</div>
        <div style="font-size: 0.85rem;">${esc(err.message)}</div>
      </div>
    `;
    return;
  }

  if (searchInput) {
    searchInput.addEventListener("input", function() {
      searchQuery = this.value.trim().toLowerCase();
      renderConversationList();
    });
  }

  async function loadAndRenderActiveThread(resetPagination = true) {
    if (!activeConvId) {
      activeMessages = [];
      hasMoreMessages = false;
      renderChatThread();
      return;
    }

    if (resetPagination) {
      chatPane.innerHTML = `
        <div class="cs-chat-empty-state">
          <div class="cs-chat-empty-icon">⏳</div>
          <h3 style="color: var(--navy); margin-bottom: 8px;">Loading messages...</h3>
        </div>
      `;
    }

    try {
      const res = await getMessages(activeConvId, { limit: 30 });
      activeMessages = res.messages;
      hasMoreMessages = res.hasMore;
      await markConversationMessagesRead(activeConvId);
      renderChatThread();
      setupRealtimeForActiveConv();
    } catch (err) {
      chatPane.innerHTML = `
        <div class="cs-chat-empty-state">
          <div class="cs-chat-empty-icon">⚠️</div>
          <h3 style="color: var(--navy); margin-bottom: 8px;">Error loading chat</h3>
          <p style="font-size: 0.9rem;">${esc(err.message)}</p>
        </div>
      `;
    }
  }

  function setupRealtimeForActiveConv() {
    if (unsubscribeRealtime) {
      unsubscribeRealtime();
      unsubscribeRealtime = null;
    }
    if (!activeConvId || typeof subscribeToConversationMessages !== "function") return;

    unsubscribeRealtime = subscribeToConversationMessages(activeConvId, async newMsg => {
      if (activeMessages.some(m => String(m.id) === String(newMsg.id))) return;
      activeMessages.push(newMsg);
      if (!newMsg.isMe) {
        await markConversationMessagesRead(activeConvId);
      }
      renderChatThread();
    });
  }

  function renderConversationList() {
    let filtered = conversations;
    if (searchQuery) {
      filtered = conversations.filter(c => {
        const userName = (c.otherUser?.name || "").toLowerCase();
        const itemTitle = (c.itemTitle || "").toLowerCase();
        return userName.includes(searchQuery) || itemTitle.includes(searchQuery);
      });
    }

    if (filtered.length === 0) {
      convListContainer.innerHTML = `
        <div style="padding: 36px 20px; text-align: center; color: var(--secondary-text);">
          <div style="font-size: 2.2rem; margin-bottom: 8px;">💬</div>
          <div style="font-weight: 700; color: var(--navy); margin-bottom: 4px;">No Conversations Found</div>
          <div style="font-size: 0.85rem;">Message a student seller from any listing to start chatting.</div>
        </div>
      `;
      return;
    }

    convListContainer.innerHTML = filtered.map(conv => {
      const isActive = String(conv.id) === String(activeConvId);
      const other = conv.otherUser || { name: "Campus Student", university: "Campus Community" };
      const initials = typeof getUserInitials === "function" ? getUserInitials(other.name) : "CS";

      return `
        <div class="cs-conv-item ${isActive ? "active" : ""}" onclick="window.selectConversation('${esc(conv.id)}')" role="tab" aria-selected="${isActive}">
          <div class="cs-conv-avatar-wrap">
            <div class="cs-avatar-circle">${esc(initials)}</div>
            <span class="cs-online-dot" title="Verified Student"></span>
          </div>
          <div class="cs-conv-content">
            <div class="cs-conv-top-row">
              <span class="cs-conv-name">${esc(other.name)}</span>
              <span class="cs-conv-time">${esc(conv.lastUpdated || "Recently")}</span>
            </div>
            <div class="cs-conv-item-title">${esc(conv.itemTitle || "Campus Listing")}</div>
            <div class="cs-conv-preview">${esc(conv.itemStatus || "Campus exchange")}</div>
          </div>
        </div>
      `;
    }).join("");
  }

  function renderChatThread() {
    const activeConv = conversations.find(c => String(c.id) === String(activeConvId));

    if (!activeConv) {
      chatPane.innerHTML = `
        <div class="cs-chat-empty-state">
          <div class="cs-chat-empty-icon">📬</div>
          <h3 style="color: var(--navy); margin-bottom: 8px;">Select a Conversation</h3>
          <p style="max-width: 360px; margin: 0 auto 20px auto; font-size: 0.95rem;">
            Choose a conversation from the list on the left to chat with student buyers or sellers.
          </p>
        </div>
      `;
      return;
    }

    const other = activeConv.otherUser || { name: "Campus Student", university: "Campus Community" };
    const initials = typeof getUserInitials === "function" ? getUserInitials(other.name) : "CS";
    const priceFormatted = typeof formatINR === "function" ? formatINR(activeConv.itemPrice || 0) : "₹" + (activeConv.itemPrice || 0);
    const detailUrl = typeof getAppUrl === "function"
      ? (activeConv.itemId ? getAppUrl("item-details.html?id=" + encodeURIComponent(activeConv.itemId)) : getAppUrl("explore.html"))
      : (activeConv.itemId ? "item-details.html?id=" + encodeURIComponent(activeConv.itemId) : "explore.html");

    chatPane.innerHTML = `
      <div class="cs-chat-header">
        <div class="cs-chat-user-info">
          <button type="button" class="cs-mobile-back-btn" onclick="window.closeMobileChat()" aria-label="Back to conversations">
            ← Back
          </button>
          <div class="cs-conv-avatar-wrap">
            <div class="cs-avatar-circle sm">${esc(initials)}</div>
            <span class="cs-online-dot"></span>
          </div>
          <div>
            <h3 style="margin: 0; font-size: 1.05rem; font-weight: 700; color: var(--navy); line-height: 1.2;">
              ${esc(other.name)}
            </h3>
            <span style="font-size: 0.8rem; color: var(--secondary-text);">
              ${esc(other.university || "Campus Community")} &bull; <strong style="color: #10B981;">Verified Peer</strong>
            </span>
          </div>
        </div>
      </div>

      <div class="cs-listing-context-strip">
        <div class="cs-listing-item-info">
          <img
            src="${esc(activeConv.itemImage || "")}"
            alt="${esc(activeConv.itemTitle)}"
            class="cs-listing-thumb"
          />
          <div style="min-width: 0;">
            <div class="cs-listing-meta-title">${esc(activeConv.itemTitle)}</div>
            <div class="cs-listing-negotiating-badge">${esc(activeConv.itemStatus || "Negotiating campus exchange")}</div>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 14px; flex-shrink: 0;">
          <span class="cs-listing-price-tag">${esc(priceFormatted)}</span>
          <a href="${detailUrl}" class="btn btn-outline btn-sm" style="font-size: 0.8rem; padding: 6px 12px; border-radius: 8px;">
            View Item
          </a>
        </div>
      </div>

      <div class="cs-verified-chat-banner">
        <span>🛡️</span> CAMPUS VERIFIED CHAT &bull; SUPABASE REALTIME
      </div>

      <div id="cs-messages-body" class="cs-chat-body">
        ${hasMoreMessages ? `
          <div style="text-align: center; margin-bottom: 12px;">
            <button type="button" id="cs-load-older-btn" class="btn btn-outline btn-sm">Load Older Messages</button>
          </div>
        ` : ""}
        ${activeMessages.length === 0 ? `
          <div style="text-align: center; color: var(--secondary-text); padding: 32px 16px; font-size: 0.9rem;">
            No messages yet. Say hello to arrange a campus meetup!
          </div>
        ` : activeMessages.map(msg => `
          <div class="cs-msg-row ${msg.isMe ? "outgoing" : "incoming"}">
            <div class="cs-msg-bubble">${esc(msg.text)}</div>
            <div class="cs-msg-time">${esc(msg.timestamp || "Just now")} ${msg.isMe ? (msg.isRead ? "✓✓" : "✓") : ""}</div>
          </div>
        `).join("")}
      </div>

      <div class="cs-chat-input-bar">
        <form id="cs-chat-form" class="cs-chat-form">
          <input
            type="text"
            id="cs-chat-text-input"
            class="cs-chat-input"
            placeholder="Type a message or propose a campus meetup..."
            maxlength="2000"
            autocomplete="off"
            required
          />
          <button type="submit" id="cs-send-btn" class="cs-send-btn">
            Send 🚀
          </button>
        </form>
      </div>
    `;

    const body = document.getElementById("cs-messages-body");
    if (body) {
      body.scrollTop = body.scrollHeight;
    }

    const loadOlderBtn = document.getElementById("cs-load-older-btn");
    if (loadOlderBtn && activeMessages.length > 0) {
      loadOlderBtn.addEventListener("click", async function() {
        loadOlderBtn.disabled = true;
        loadOlderBtn.textContent = "Loading...";
        try {
          const oldest = activeMessages[0].createdAt;
          const older = await getMessages(activeConvId, { limit: 30, before: oldest });
          activeMessages = older.messages.concat(activeMessages);
          hasMoreMessages = older.hasMore;
          renderChatThread();
        } catch (err) {
          showToast(err.message || "Failed to load older messages", "error");
          loadOlderBtn.disabled = false;
          loadOlderBtn.textContent = "Load Older Messages";
        }
      });
    }

    const sendForm = document.getElementById("cs-chat-form");
    const sendInput = document.getElementById("cs-chat-text-input");
    const sendBtn = document.getElementById("cs-send-btn");

    if (sendForm && sendInput) {
      sendForm.addEventListener("submit", async function(e) {
        e.preventDefault();
        const text = sendInput.value.trim();
        if (!text) return;

        if (sendBtn) sendBtn.disabled = true;
        try {
          const sentMsg = await sendChatMessage(activeConv.id, text);
          sendInput.value = "";
          if (sentMsg && !activeMessages.some(m => String(m.id) === String(sentMsg.id))) {
            activeMessages.push(sentMsg);
          }
          renderChatThread();
        } catch (err) {
          showToast(err.message || "Failed to send message", "error");
        } finally {
          if (sendBtn) sendBtn.disabled = false;
        }
      });
    }
  }

  window.selectConversation = async function(convId) {
    activeConvId = convId;
    if (container) container.classList.add("chat-active");
    renderConversationList();
    await loadAndRenderActiveThread(true);
  };

  window.closeMobileChat = function() {
    if (container) container.classList.remove("chat-active");
  };

  renderConversationList();
  await loadAndRenderActiveThread(true);
});
