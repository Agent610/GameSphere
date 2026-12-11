// Unit tests for the IGDB client (services/igdbClient.js) using a mocked fetch.
//
// Run with: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import { createIgdbClient } from "../services/igdbClient.js";

test("createIgdbClient requires Twitch credentials", () => {
  assert.throws(() => createIgdbClient({}), /TWITCH_CLIENT_ID/);
});

test("createIgdbClient caches the OAuth token and retries 429 responses", async () => {
  const originalFetch = globalThis.fetch;
  let tokenCalls = 0;
  let gameCalls = 0;

  globalThis.fetch = async (url) => {
    if (String(url).includes("id.twitch.tv/oauth2/token")) {
      tokenCalls += 1;
      return new Response(
        JSON.stringify({ access_token: "tok-123", expires_in: 3600 }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }

    gameCalls += 1;
    if (gameCalls === 1) {
      return new Response(JSON.stringify({ message: "Too Many Requests" }), {
        status: 429,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify([{ id: 1, name: "Halo 3" }]), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    const client = createIgdbClient({
      clientId: "cid",
      clientSecret: "csecret",
    });

    const first = await client.query("games", "fields name; limit 1;");
    const second = await client.query("games", "fields name; limit 1;");

    assert.deepEqual(first, [{ id: 1, name: "Halo 3" }]);
    assert.deepEqual(second, [{ id: 1, name: "Halo 3" }]);
    assert.equal(tokenCalls, 1);
    assert.equal(gameCalls, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("createIgdbClient throws descriptive errors when Twitch or IGDB fails", async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () =>
    new Response(JSON.stringify({ message: "invalid client" }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });

  try {
    const client = createIgdbClient({
      clientId: "cid",
      clientSecret: "bad",
    });
    await assert.rejects(
      () => client.query("games", "fields name;"),
      /Twitch rejected the IGDB credentials \(403\)/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
