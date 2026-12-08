// End-to-end tests that exercise the API against a real MongoDB.
//
// Each run creates a database with a unique throwaway name and drops it at the
// end, so your development data is never touched.
//
// Run with: npm test
// By default they connect to MongoDB on this machine. To use another server:
//   MONGODB_TEST_URI=mongodb://host:27017 npm test
// If no MongoDB can be reached, these tests are skipped rather than failed.

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import mongoose from "mongoose";

// authMiddleware and issueToken read this at request time. server.js normally
// checks it at startup, but the tests import app.js directly.
process.env.JWT_SECRET = "test-only-secret-that-is-at-least-32-characters";
// The tests register many accounts in a few seconds, which would otherwise trip
// the login/register rate limit (see middleware/rateLimiter.js).
process.env.AUTH_RATE_LIMIT_MAX = "1000";
process.env.API_RATE_LIMIT_MAX = "10000";
const { default: app } = await import("../app.js");

const mongoUri = process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017";
const dbName = `gamesphere_test_${Date.now()}_${process.pid}`;

let server;
let baseUrl;
let databaseAvailable = false;

before(async () => {
  try {
    await mongoose.connect(mongoUri, {
      dbName,
      serverSelectionTimeoutMS: 2000, // fail fast when MongoDB is not running
    });
    // Wait for the unique indexes to exist; the duplicate tests depend on them.
    await Promise.all(
      Object.values(mongoose.models).map((model) => model.init()),
    );
    databaseAvailable = true;
  } catch {
    return; // every test below will skip itself
  }

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (databaseAvailable) {
    await mongoose.connection.dropDatabase();
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
});

// Sends a JSON request and returns { status, body }.
async function api(method, path, { body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(baseUrl + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

// Registers a new account and returns { token, user }.
let accountCounter = 0;
async function createAccount(overrides = {}) {
  accountCounter += 1;
  const { status, body } = await api("POST", "/api/auth/register", {
    body: {
      firstName: "Test",
      lastName: "Player",
      email: `player${accountCounter}@example.com`,
      password: "correct horse battery",
      platform: "PC",
      ...overrides,
    },
  });
  assert.equal(status, 201);
  return body;
}

// Wraps test() so each test skips itself when MongoDB is unavailable.
function dbTest(name, fn) {
  test(name, async (t) => {
    if (!databaseAvailable) {
      t.skip("MongoDB is not reachable");
      return;
    }
    await fn(t);
  });
}

dbTest("register, login, and read the current account", async () => {
  const account = await createAccount({ email: "Flow@Example.com" });
  assert.equal(account.user.email, "flow@example.com"); // stored lowercase
  assert.equal(account.user.passwordHash, undefined); // never exposed

  const login = await api("POST", "/api/auth/login", {
    body: { email: "flow@example.com", password: "correct horse battery" },
  });
  assert.equal(login.status, 200);

  const me = await api("GET", "/api/auth/me", { token: login.body.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.user._id, account.user._id);

  // The login form's email input is called "name", so that works too.
  const formLogin = await api("POST", "/api/auth/login", {
    body: { name: "flow@example.com", password: "correct horse battery" },
  });
  assert.equal(formLogin.status, 200);
  assert.equal(formLogin.body.user._id, account.user._id);

  const wrong = await api("POST", "/api/auth/login", {
    body: { email: "flow@example.com", password: "not the password" },
  });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error.code, "INVALID_CREDENTIALS");
});

dbTest("two people with the same name can both register", async () => {
  const first = await createAccount({ firstName: "Sam", lastName: "Twin" });
  const second = await createAccount({ firstName: "Sam", lastName: "Twin" });

  assert.equal(first.user.username, "sam.twin");
  assert.match(second.user.username, /^sam\.twin\d{4}$/);
});

dbTest("duplicate emails and chosen usernames are rejected", async () => {
  await createAccount({ email: "taken@example.com", username: "taken_name" });

  const sameEmail = await api("POST", "/api/auth/register", {
    body: {
      firstName: "A",
      lastName: "B",
      email: "taken@example.com",
      password: "long enough password",
      platform: "PC",
    },
  });
  assert.equal(sameEmail.status, 409);
  assert.equal(sameEmail.body.error.code, "ACCOUNT_EXISTS");

  const sameUsername = await api("POST", "/api/auth/register", {
    body: {
      firstName: "A",
      lastName: "B",
      email: "other@example.com",
      username: "Taken_Name",
      password: "long enough password",
      platform: "PC",
    },
  });
  assert.equal(sameUsername.status, 409);
  assert.equal(sameUsername.body.error.code, "USERNAME_TAKEN");
});

dbTest("profile updates are validated and public profiles hide email", async () => {
  const { token, user } = await createAccount();

  const bad = await api("PATCH", "/api/users/me", {
    token,
    body: { username: "has spaces" },
  });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, "INVALID_USERNAME");

  const good = await api("PATCH", "/api/users/me", {
    token,
    body: { firstName: "Renamed", platform: "Xbox" },
  });
  assert.equal(good.status, 200);
  assert.equal(good.body.user.firstName, "Renamed");

  const profile = await api("GET", `/api/users/${user._id}`);
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.platform, "Xbox");
  assert.equal(profile.body.user.email, undefined);
});

dbTest("library and wishlist entries are unique and owner-only", async () => {
  const owner = await createAccount();
  const stranger = await createAccount();

  const game = await api("POST", "/api/games", {
    token: owner.token,
    body: { title: "Library Test Game", platforms: ["PC"] },
  });
  assert.equal(game.status, 201);
  const gameId = game.body.game._id;

  const entry = await api("POST", "/api/me/games", {
    token: owner.token,
    body: { gameId, status: "playing" },
  });
  assert.equal(entry.status, 201);

  const duplicate = await api("POST", "/api/me/games", {
    token: owner.token,
    body: { gameId },
  });
  assert.equal(duplicate.status, 409);

  const entryPath = `/api/me/games/${entry.body.entry._id}`;
  const outOfRange = await api("PATCH", entryPath, {
    token: owner.token,
    body: { rating: 11 },
  });
  assert.equal(outOfRange.status, 400);

  // Someone else's token must not be able to change or delete the entry.
  const hijack = await api("PATCH", entryPath, {
    token: stranger.token,
    body: { status: "completed" },
  });
  assert.equal(hijack.status, 404);

  const completed = await api("PATCH", entryPath, {
    token: owner.token,
    body: { status: "completed", rating: 9 },
  });
  assert.equal(completed.body.entry.status, "completed");

  const wish = await api("POST", "/api/me/wishlist", {
    token: owner.token,
    body: { gameId },
  });
  assert.equal(wish.status, 201);
  const wishAgain = await api("POST", "/api/me/wishlist", {
    token: owner.token,
    body: { gameId },
  });
  assert.equal(wishAgain.status, 409);
});

dbTest("the feed shows posts from followed users only", async () => {
  const author = await createAccount();
  const follower = await createAccount();
  const stranger = await createAccount();

  const post = await api("POST", "/api/posts", {
    token: author.token,
    body: { content: "Finished the campaign!" },
  });
  assert.equal(post.status, 201);
  assert.equal(post.body.post.author.email, undefined);

  // Following twice is allowed and has no extra effect.
  const followPath = `/api/users/${author.user._id}/follow`;
  assert.equal((await api("POST", followPath, { token: follower.token })).status, 204);
  assert.equal((await api("POST", followPath, { token: follower.token })).status, 204);

  const followers = await api("GET", `/api/users/${author.user._id}/followers`);
  assert.equal(followers.body.users.length, 1);

  const followerFeed = await api("GET", "/api/posts/feed", { token: follower.token });
  assert.equal(followerFeed.body.posts.length, 1);
  assert.equal(followerFeed.body.posts[0].content, "Finished the campaign!");

  const strangerFeed = await api("GET", "/api/posts/feed", { token: stranger.token });
  assert.equal(strangerFeed.body.posts.length, 0);

  // Only the author may edit a post.
  const postPath = `/api/posts/${post.body.post._id}`;
  const hijack = await api("PATCH", postPath, {
    token: stranger.token,
    body: { content: "edited by someone else" },
  });
  assert.equal(hijack.status, 404);
});

dbTest("deleting an account removes its data and invalidates its token", async () => {
  const leaving = await createAccount();
  const staying = await createAccount();

  await api("POST", "/api/posts", {
    token: leaving.token,
    body: { content: "Goodbye" },
  });
  await api("POST", `/api/users/${leaving.user._id}/follow`, {
    token: staying.token,
  });

  const deleted = await api("DELETE", "/api/users/me", { token: leaving.token });
  assert.equal(deleted.status, 204);

  const afterDelete = await api("GET", "/api/auth/me", { token: leaving.token });
  assert.equal(afterDelete.status, 401);

  const feed = await api("GET", "/api/posts/feed", { token: staying.token });
  assert.equal(feed.body.posts.length, 0);

  const following = await api("GET", `/api/users/${staying.user._id}/following`);
  assert.equal(following.body.users.length, 0);
});

dbTest("the catalog searches, filters, and sorts imported games", async () => {
  const { Game } = await import("../models/Game.js");
  await Game.insertMany([
    {
      igdbId: 101,
      title: "Halo 3",
      platforms: ["Xbox 360"],
      genres: ["Shooter"],
      description: "Finish the fight.",
      releaseDate: new Date("2007-09-25"),
      totalRating: 88,
      totalRatingCount: 1500,
    },
    {
      igdbId: 102,
      title: "Halo Obscure",
      platforms: ["PC (Microsoft Windows)"],
      genres: ["Shooter"],
      releaseDate: new Date("2015-01-01"),
      totalRating: 100,
      totalRatingCount: 1,
    },
    {
      igdbId: 103,
      title: "Chalo Chalo",
      platforms: ["PlayStation 5"],
      genres: ["Racing"],
      releaseDate: new Date("2020-01-01"),
    },
    {
      igdbId: 104,
      title: "Halo Future",
      platforms: ["Xbox Series X|S"],
      genres: ["Shooter"],
      releaseDate: new Date("2999-01-01"),
    },
  ]);

  const titles = (body) => body.games.map((game) => game.title);

  // Most-rated first, so one perfect rating does not beat 1,500 good ones.
  const search = await api("GET", "/api/games?q=halo");
  assert.equal(search.status, 200);
  assert.deepEqual(titles(search.body), [
    "Halo 3",
    "Halo Obscure",
    "Halo Future",
  ]);
  assert.equal(search.body.pagination.total, 3);
  assert.equal(search.body.games[0].description, undefined);

  const xbox = await api("GET", "/api/games?platform=Xbox&sort=title");
  assert.deepEqual(titles(xbox.body), ["Halo 3", "Halo Future"]);

  const playstation = await api("GET", "/api/games?platform=PlayStation");
  assert.deepEqual(titles(playstation.body), ["Chalo Chalo"]);

  const exact = await api("GET", "/api/games?platform=Xbox%20360");
  assert.deepEqual(titles(exact.body), ["Halo 3"]);

  const racing = await api("GET", "/api/games?genre=Racing");
  assert.deepEqual(titles(racing.body), ["Chalo Chalo"]);

  // Unreleased games are left out of "newest".
  const newest = await api("GET", "/api/games?q=halo&sort=newest");
  assert.deepEqual(titles(newest.body), ["Halo Obscure", "Halo 3"]);

  const badSort = await api("GET", "/api/games?sort=random");
  assert.equal(badSort.status, 400);
  assert.equal(badSort.body.error.code, "INVALID_SORT");

  const genres = await api("GET", "/api/games/genres");
  assert.equal(genres.status, 200);
  assert.ok(genres.body.genres.includes("Racing"));
  assert.ok(genres.body.genres.includes("Shooter"));

  const one = await api("GET", `/api/games/${search.body.games[0]._id}`);
  assert.equal(one.body.game.description, "Finish the fight.");

  // A game added by a user can use an IGDB platform name, and is then found by
  // that platform's group.
  const { token } = await createAccount();
  const added = await api("POST", "/api/games", {
    token,
    body: { title: "Halo Fan Remake", platforms: ["PlayStation 4"] },
  });
  assert.equal(added.status, 201);
  const unknown = await api("POST", "/api/games", {
    token,
    body: { title: "Nowhere", platforms: ["Toaster"] },
  });
  assert.equal(unknown.status, 400);
  assert.equal(unknown.body.error.code, "INVALID_PLATFORMS");
});

dbTest("registration validates email, password length, username, and platform", async () => {
  const base = {
    firstName: "Valid",
    lastName: "User",
    email: "validcheck@example.com",
    password: "strong password",
    platform: "PC",
  };

  const badEmail = await api("POST", "/api/auth/register", {
    body: { ...base, email: "not-an-email" },
  });
  assert.equal(badEmail.status, 400);
  assert.equal(badEmail.body.error.code, "INVALID_EMAIL");

  const shortPass = await api("POST", "/api/auth/register", {
    body: { ...base, password: "short" },
  });
  assert.equal(shortPass.status, 400);
  assert.equal(shortPass.body.error.code, "WEAK_PASSWORD");

  const longPass = await api("POST", "/api/auth/register", {
    body: { ...base, password: "a".repeat(73) },
  });
  assert.equal(longPass.status, 400);
  assert.equal(longPass.body.error.code, "INVALID_INPUT");

  const badPlatform = await api("POST", "/api/auth/register", {
    body: { ...base, platform: "Dreamcast" },
  });
  assert.equal(badPlatform.status, 400);
  assert.equal(badPlatform.body.error.code, "INVALID_PLATFORM");
});

dbTest("GET /api/users searches public profiles without exposing email", async () => {
  await createAccount({
    firstName: "Zelda",
    lastName: "Searcher",
    username: "zelda.searcher",
  });

  const res = await api("GET", "/api/users?q=zelda");
  assert.equal(res.status, 200);
  assert.ok(res.body.users.length >= 1);
  assert.equal(res.body.users[0].username, "zelda.searcher");
  assert.equal(res.body.users[0].email, undefined);
  assert.equal(res.body.users[0].passwordHash, undefined);
  assert.ok(res.body.pagination.total >= 1);
});

dbTest("POST /api/games validates coverUrl, genres, description, and releaseDate", async () => {
  const { token } = await createAccount();

  const badUrl = await api("POST", "/api/games", {
    token,
    body: { title: "XSS Game", coverUrl: "javascript:alert(1)" },
  });
  assert.equal(badUrl.status, 400);
  assert.equal(badUrl.body.error.code, "INVALID_COVER_URL");

  const badDesc = await api("POST", "/api/games", {
    token,
    body: { title: "Injection Game", description: { $gt: "" } },
  });
  assert.equal(badDesc.status, 400);
  assert.equal(badDesc.body.error.code, "INVALID_INPUT");

  const badDate = await api("POST", "/api/games", {
    token,
    body: { title: "Bad Date Game", releaseDate: "not-a-date" },
  });
  assert.equal(badDate.status, 400);
  assert.equal(badDate.body.error.code, "INVALID_INPUT");

  const blankGenre = await api("POST", "/api/games", {
    token,
    body: { title: "Blank Genre", genres: ["  "] },
  });
  assert.equal(blankGenre.status, 400);
  assert.equal(blankGenre.body.error.code, "INVALID_GENRES");

  const deduped = await api("POST", "/api/games", {
    token,
    body: {
      title: "Clean Game",
      platforms: ["PC", "PC"],
      genres: ["RPG", " RPG "],
      coverUrl: " https://example.com/cover.jpg ",
      releaseDate: "2025-01-15",
    },
  });
  assert.equal(deduped.status, 201);
  assert.deepEqual(deduped.body.game.platforms, ["PC"]);
  assert.deepEqual(deduped.body.game.genres, ["RPG"]);
  assert.equal(deduped.body.game.coverUrl, "https://example.com/cover.jpg");
});

dbTest("library and wishlist support filtering, clearing fields, and owner-only deletes", async () => {
  const owner = await createAccount();
  const stranger = await createAccount();
  const gameRes = await api("POST", "/api/games", {
    token: owner.token,
    body: { title: "Library Deep Test", platforms: ["PC"] },
  });
  const gameId = gameRes.body.game._id;

  const badStatus = await api("POST", "/api/me/games", {
    token: owner.token,
    body: { gameId, status: "abandoned" },
  });
  assert.equal(badStatus.status, 400);
  assert.equal(badStatus.body.error.code, "INVALID_STATUS");

  const created = await api("POST", "/api/me/games", {
    token: owner.token,
    body: {
      gameId,
      status: "playing",
      rating: 8,
      notes: "Great so far",
      startedAt: "2026-01-01",
    },
  });
  assert.equal(created.status, 201);
  const entryId = created.body.entry._id;

  const filtered = await api("GET", "/api/me/games?status=playing", {
    token: owner.token,
  });
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.games.length, 1);

  const cleared = await api("PATCH", `/api/me/games/${entryId}`, {
    token: owner.token,
    body: { rating: null, notes: null, startedAt: null },
  });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.entry.rating, undefined);
  assert.equal(cleared.body.entry.notes, undefined);
  assert.equal(cleared.body.entry.startedAt, undefined);

  const strangerDelete = await api("DELETE", `/api/me/games/${entryId}`, {
    token: stranger.token,
  });
  assert.equal(strangerDelete.status, 404);

  const ownerDelete = await api("DELETE", `/api/me/games/${entryId}`, {
    token: owner.token,
  });
  assert.equal(ownerDelete.status, 204);

  const wish = await api("POST", "/api/me/wishlist", {
    token: owner.token,
    body: { gameId },
  });
  assert.equal(wish.status, 201);
  const itemId = wish.body.item._id;

  const strangerWishDel = await api("DELETE", `/api/me/wishlist/${itemId}`, {
    token: stranger.token,
  });
  assert.equal(strangerWishDel.status, 404);

  const ownerWishDel = await api("DELETE", `/api/me/wishlist/${itemId}`, {
    token: owner.token,
  });
  assert.equal(ownerWishDel.status, 204);
});

dbTest("follows and posts full lifecycle (get single, user posts, unfollow, delete)", async () => {
  const alice = await createAccount();
  const bob = await createAccount();

  const selfFollow = await api("POST", `/api/users/${alice.user._id}/follow`, {
    token: alice.token,
  });
  assert.equal(selfFollow.status, 400);
  assert.equal(selfFollow.body.error.code, "INVALID_FOLLOW");

  await api("POST", `/api/users/${bob.user._id}/follow`, {
    token: alice.token,
  });
  const unfollow = await api("DELETE", `/api/users/${bob.user._id}/follow`, {
    token: alice.token,
  });
  assert.equal(unfollow.status, 204);

  const gameRes = await api("POST", "/api/games", {
    token: alice.token,
    body: { title: "Post Game", platforms: ["PC"] },
  });
  const postRes = await api("POST", "/api/posts", {
    token: alice.token,
    body: { content: "Playing now!", gameId: gameRes.body.game._id },
  });
  assert.equal(postRes.status, 201);
  const postId = postRes.body.post._id;

  const single = await api("GET", `/api/posts/${postId}`);
  assert.equal(single.status, 200);
  assert.equal(single.body.post.game.title, "Post Game");

  const userPosts = await api("GET", `/api/posts/user/${alice.user._id}`);
  assert.equal(userPosts.status, 200);
  assert.equal(userPosts.body.posts.length, 1);

  const clearedGame = await api("PATCH", `/api/posts/${postId}`, {
    token: alice.token,
    body: { gameId: null },
  });
  assert.equal(clearedGame.status, 200);
  assert.equal(clearedGame.body.post.game, undefined);

  const strangerDelete = await api("DELETE", `/api/posts/${postId}`, {
    token: bob.token,
  });
  assert.equal(strangerDelete.status, 404);

  const ownerDelete = await api("DELETE", `/api/posts/${postId}`, {
    token: alice.token,
  });
  assert.equal(ownerDelete.status, 204);

  const afterDelete = await api("GET", `/api/posts/${postId}`);
  assert.equal(afterDelete.status, 404);
});

dbTest("library auto-populates startedAt and completedAt on status transitions", async () => {
  const { token } = await createAccount();
  const gameRes = await api("POST", "/api/games", {
    token,
    body: { title: "Auto Timestamp Game", platforms: ["PC"] },
  });
  const gameId = gameRes.body.game._id;

  const added = await api("POST", "/api/me/games", {
    token,
    body: { gameId, status: "next" },
  });
  assert.equal(added.status, 201);
  assert.equal(added.body.entry.startedAt, undefined);
  assert.equal(added.body.entry.completedAt, undefined);

  const playing = await api("PATCH", `/api/me/games/${added.body.entry._id}`, {
    token,
    body: { status: "playing" },
  });
  assert.equal(playing.status, 200);
  assert.ok(playing.body.entry.startedAt);
  assert.equal(playing.body.entry.completedAt, undefined);

  const completed = await api(
    "PATCH",
    `/api/me/games/${added.body.entry._id}`,
    {
      token,
      body: { status: "completed" },
    },
  );
  assert.equal(completed.status, 200);
  assert.equal(completed.body.entry.startedAt, playing.body.entry.startedAt);
  assert.ok(completed.body.entry.completedAt);
});

dbTest("PATCH /api/auth/password verifies current password and updates hash", async () => {
  const account = await createAccount({ email: "pwchange@example.com" });

  const wrongCurrent = await api("PATCH", "/api/auth/password", {
    token: account.token,
    body: {
      currentPassword: "wrong password",
      newPassword: "brand new password",
    },
  });
  assert.equal(wrongCurrent.status, 401);
  assert.equal(wrongCurrent.body.error.code, "INVALID_CREDENTIALS");

  const changed = await api("PATCH", "/api/auth/password", {
    token: account.token,
    body: {
      currentPassword: "correct horse battery",
      newPassword: "brand new password",
    },
  });
  assert.equal(changed.status, 204);

  const oldLogin = await api("POST", "/api/auth/login", {
    body: { email: "pwchange@example.com", password: "correct horse battery" },
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await api("POST", "/api/auth/login", {
    body: { email: "pwchange@example.com", password: "brand new password" },
  });
  assert.equal(newLogin.status, 200);
});

dbTest("post likes, comments, discover feed, and cascading delete", async () => {
  const author = await createAccount();
  const reader = await createAccount();

  const postRes = await api("POST", "/api/posts", {
    token: author.token,
    body: { content: "Discoverable post!" },
  });
  const postId = postRes.body.post._id;
  assert.equal(postRes.body.post.likeCount, 0);
  assert.equal(postRes.body.post.commentCount, 0);
  assert.equal(postRes.body.post.likedByMe, false);

  // Like twice is idempotent.
  assert.equal(
    (await api("POST", `/api/posts/${postId}/like`, { token: reader.token }))
      .status,
    204,
  );
  assert.equal(
    (await api("POST", `/api/posts/${postId}/like`, { token: reader.token }))
      .status,
    204,
  );

  const commentRes = await api("POST", `/api/posts/${postId}/comments`, {
    token: reader.token,
    body: { content: "Nice post!" },
  });
  assert.equal(commentRes.status, 201);
  assert.equal(commentRes.body.comment.content, "Nice post!");
  const commentId = commentRes.body.comment._id;

  const discoverSignedIn = await api("GET", "/api/posts/discover", {
    token: reader.token,
  });
  assert.equal(discoverSignedIn.status, 200);
  const found = discoverSignedIn.body.posts.find((p) => p._id === postId);
  assert.equal(found.likeCount, 1);
  assert.equal(found.commentCount, 1);
  assert.equal(found.likedByMe, true);

  const commentsList = await api("GET", `/api/posts/${postId}/comments`);
  assert.equal(commentsList.status, 200);
  assert.equal(commentsList.body.comments.length, 1);

  // Unlike and delete comment.
  assert.equal(
    (await api("DELETE", `/api/posts/${postId}/like`, { token: reader.token }))
      .status,
    204,
  );
  assert.equal(
    (
      await api("DELETE", `/api/posts/${postId}/comments/${commentId}`, {
        token: reader.token,
      })
    ).status,
    204,
  );

  // Post author can delete post (cascades remaining likes/comments).
  assert.equal(
    (await api("DELETE", `/api/posts/${postId}`, { token: author.token }))
      .status,
    204,
  );
});

dbTest("public user library, stats, wishlist move-to-library, reviews, and recommendations", async () => {
  const player = await createAccount({ platform: "PC" });
  const visitor = await createAccount();

  const game1 = (
    await api("POST", "/api/games", {
      token: player.token,
      body: { title: "Played RPG", platforms: ["PC"], genres: ["RPG"] },
    })
  ).body.game;
  const game2 = (
    await api("POST", "/api/games", {
      token: player.token,
      body: { title: "Wishlist RPG", platforms: ["PC"], genres: ["RPG"] },
    })
  ).body.game;
  const game3 = (
    await api("POST", "/api/games", {
      token: player.token,
      body: { title: "Recommended RPG", platforms: ["PC"], genres: ["RPG"] },
    })
  ).body.game;

  await api("POST", "/api/me/games", {
    token: player.token,
    body: {
      gameId: game1._id,
      status: "completed",
      rating: 9,
      notes: "Masterpiece",
    },
  });

  const wish = await api("POST", "/api/me/wishlist", {
    token: player.token,
    body: { gameId: game2._id },
  });
  assert.equal(wish.status, 201);

  // Move wishlist item to library.
  const moved = await api(
    "POST",
    `/api/me/wishlist/${wish.body.item._id}/move-to-library`,
    {
      token: player.token,
      body: { status: "playing" },
    },
  );
  assert.equal(moved.status, 201);
  assert.equal(moved.body.entry.status, "playing");
  assert.ok(moved.body.entry.startedAt);

  const wishlistAfter = await api("GET", "/api/me/wishlist", {
    token: player.token,
  });
  assert.equal(wishlistAfter.body.items.length, 0);

  // Public library & stats.
  const pubLib = await api(
    "GET",
    `/api/users/${player.user._id}/games?status=completed`,
  );
  assert.equal(pubLib.status, 200);
  assert.equal(pubLib.body.games.length, 1);

  const stats = await api("GET", `/api/users/${player.user._id}/stats`);
  assert.equal(stats.status, 200);
  assert.equal(stats.body.stats.library.completed, 1);
  assert.equal(stats.body.stats.library.playing, 1);
  assert.equal(stats.body.stats.library.total, 2);
  assert.equal(stats.body.stats.library.averageRating, 9);

  // Game community reviews.
  const reviews = await api("GET", `/api/games/${game1._id}/reviews`);
  assert.equal(reviews.status, 200);
  assert.equal(reviews.body.reviews.length, 1);
  assert.equal(reviews.body.summary.ratingCount, 1);
  assert.equal(reviews.body.summary.averageRating, 9);

  // Recommendations exclude games already in library/wishlist.
  const recs = await api("GET", "/api/me/recommendations", {
    token: player.token,
  });
  assert.equal(recs.status, 200);
  const recIds = recs.body.games.map((g) => g._id);
  assert.ok(recIds.includes(game3._id));
  assert.ok(!recIds.includes(game1._id));
  assert.ok(!recIds.includes(game2._id));
});
