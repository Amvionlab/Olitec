process.env.DATA_SOURCE = "mock";

import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../app.js";
import { createToken } from "../utils/crypto.js";

const adminToken = createToken({ id: 1, email: "admin@olitec.in", role: "admin", name: "Admin" });
const customerToken = createToken({ id: 2, email: "user@olitec.in", role: "customer", name: "User" });

test("media CRUD, auth enforcement, and permanent delete-all behavior", async () => {
  const app = await buildApp();

  try {
    // 1. Public list returns initial 6 items
    const listRes = await app.inject({ method: "GET", url: "/api/media" });
    assert.equal(listRes.statusCode, 200);
    const listBody = listRes.json();
    assert.equal(listBody.success, true);
    assert.equal(listBody.data.length, 6);

    // 2. Unauthenticated and non-admin writes are blocked
    const unauthPost = await app.inject({
      method: "POST",
      url: "/api/media",
      payload: { type: "article", title: "Test Article", url: "https://olitec.in/news" },
    });
    assert.equal(unauthPost.statusCode, 401);

    const customerDelete = await app.inject({
      method: "DELETE",
      url: `/api/media/${listBody.data[0].id}`,
      headers: { authorization: `Bearer ${customerToken}` },
    });
    assert.equal(customerDelete.statusCode, 403);

    // 3. Admin creates and updates an item
    const createRes = await app.inject({
      method: "POST",
      url: "/api/media",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        type: "article",
        title: "New Grid-Tied Storage Release",
        url: "https://olitec.in/press-release",
        source: "Solar India",
        badge: "Press Release",
        excerpt: "Launch summary",
      },
    });
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json().data;
    assert.equal(created.title, "New Grid-Tied Storage Release");

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/media/${created.id}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { title: "Updated Storage Release Title" },
    });
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.json().data.title, "Updated Storage Release Title");

    // 4. Delete all items permanently — subsequent GET returns [] instead of re-seeding
    const afterAdd = await app.inject({ method: "GET", url: "/api/media" });
    const allItems = afterAdd.json().data as { id: string }[];
    assert.equal(allItems.length, 7);

    for (const item of allItems) {
      const delRes = await app.inject({
        method: "DELETE",
        url: `/api/media/${item.id}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(delRes.statusCode, 200);
    }

    const afterDeleteAll = await app.inject({ method: "GET", url: "/api/media" });
    assert.equal(afterDeleteAll.statusCode, 200);
    assert.deepEqual(afterDeleteAll.json().data, []);
  } finally {
    await app.close();
  }
});
