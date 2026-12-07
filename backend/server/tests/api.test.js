import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../src/app.js";

function startTestServer(app) {
  return new Promise(resolve => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function createMockSupabase(initialItems = []) {
  const store = [...initialItems];
  return (actingUserId = null) => ({
    from(table) {
      if (table !== "items") throw new Error("Unexpected table");
      const state = { filters: {}, mode: "select", payload: null };
      const builder = {
        select() { return builder; },
        insert(p) { state.mode = "insert"; state.payload = p; return builder; },
        update(p) { state.mode = "update"; state.payload = p; return builder; },
        delete() { state.mode = "delete"; return builder; },
        eq(col, val) { state.filters[col] = val; return builder; },
        order() { return builder; },
        limit() { return builder; },
        async maybeSingle() {
          const item = store.find(i => !state.filters.id || i.id === state.filters.id) || null;
          return { data: item, error: null };
        },
        async single() {
          if (state.mode === "insert") {
            const row = { id: "item_" + (store.length + 1), ...state.payload };
            store.push(row);
            return { data: row, error: null };
          }
          if (state.mode === "update") {
            const idx = store.findIndex(i => i.id === state.filters.id && i.seller_id === actingUserId);
            if (idx === -1) return { data: null, error: { message: "Forbidden" } };
            store[idx] = { ...store[idx], ...state.payload };
            return { data: store[idx], error: null };
          }
          return { data: null, error: null };
        },
        then(resolve) {
          if (state.mode === "delete") {
            const idx = store.findIndex(i => i.id === state.filters.id && i.seller_id === actingUserId);
            if (idx !== -1) store.splice(idx, 1);
            return resolve({ data: null, error: null });
          }
          const filtered = store.filter(i => !state.filters.status || i.status === state.filters.status);
          return resolve({ data: filtered, error: null });
        }
      };
      return builder;
    }
  });
}

test("Health check returns 200 when database is reachable", async () => {
  const app = createApp({ checkDbHealth: async () => true });
  const { server, baseUrl } = await startTestServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.status, "ok");
    assert.equal(body.error, null);
  } finally {
    server.close();
  }
});

test("POST /api/v1/items rejects unauthenticated requests with 401", async () => {
  const app = createApp({ verifyToken: async () => null });
  const { server, baseUrl } = await startTestServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/v1/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Textbook" })
    });
    assert.equal(res.status, 401);
  } finally {
    server.close();
  }
});

test("Owner can create/update/delete item; non-owner receives 403 Forbidden", async () => {
  const mockFactory = createMockSupabase([
    { id: "item-1", seller_id: "user-a", title: "CLRS", category: "Books", type: "sell", condition: "Good", price_paise: 50000, status: "active" }
  ]);

  const app = createApp({
    verifyToken: async token => {
      if (token === "token-a") return { id: "user-a" };
      if (token === "token-b") return { id: "user-b" };
      return null;
    },
    getAnonClient: () => mockFactory(null),
    getUserClient: token => mockFactory(token === "token-a" ? "user-a" : "user-b")
  });

  const { server, baseUrl } = await startTestServer(app);
  try {
    // Non-owner cannot PATCH User A's item
    const nonOwnerPatch = await fetch(`${baseUrl}/api/v1/items/item-1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: "Bearer token-b" },
      body: JSON.stringify({ status: "sold" })
    });
    assert.equal(nonOwnerPatch.status, 403);

    // Non-owner cannot DELETE User A's item
    const nonOwnerDel = await fetch(`${baseUrl}/api/v1/items/item-1`, {
      method: "DELETE",
      headers: { Authorization: "Bearer token-b" }
    });
    assert.equal(nonOwnerDel.status, 403);

    // Owner can PATCH own item
    const ownerPatch = await fetch(`${baseUrl}/api/v1/items/item-1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: "Bearer token-a" },
      body: JSON.stringify({ status: "sold" })
    });
    assert.equal(ownerPatch.status, 200);
    const patchBody = await ownerPatch.json();
    assert.equal(patchBody.data.status, "sold");

    // Owner can CREATE item (seller_id derived from token, ignoring client seller_id)
    const ownerPost = await fetch(`${baseUrl}/api/v1/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer token-a" },
      body: JSON.stringify({
        seller_id: "spoofed-user",
        title: "Casio Calculator",
        category: "Electronics",
        type: "sell",
        condition: "Like New",
        price_paise: 85000
      })
    });
    assert.equal(ownerPost.status, 201);
    const postBody = await ownerPost.json();
    assert.equal(postBody.data.seller_id, "user-a");

    // Owner can DELETE own item
    const ownerDel = await fetch(`${baseUrl}/api/v1/items/item-1`, {
      method: "DELETE",
      headers: { Authorization: "Bearer token-a" }
    });
    assert.equal(ownerDel.status, 200);
  } finally {
    server.close();
  }
});
