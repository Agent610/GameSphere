// Unit tests for validation helpers, pagination, and RSS parsing.
//
// Run with: npm test

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  confirmYouTubeImages,
  parseFeed,
  upgradeImageUrl,
} from "../services/newsService.js";
import { escapeRegex, getPagination } from "../utils/pagination.js";
import {
  optionalDate,
  optionalRating,
  optionalText,
  requireObjectId,
  requireText,
  USERNAME_PATTERN,
} from "../utils/requestValidation.js";

test("requireObjectId accepts 24-char hex strings and rejects non-strings or invalid ids", () => {
  const validId = "507f1f77bcf86cd799439011";
  assert.equal(requireObjectId(validId, "userId"), validId);

  for (const bad of ["not-an-id", "", null, undefined, 123456, { $ne: "" }]) {
    assert.throws(() => requireObjectId(bad, "userId"), { code: "INVALID_ID" });
  }
});

test("requireText trims strings and rejects missing, blank, non-string, or oversized values", () => {
  assert.equal(requireText("  Halo 3  ", "title", 20), "Halo 3");

  assert.throws(() => requireText(undefined, "title", 20), {
    code: "INVALID_INPUT",
  });
  assert.throws(() => requireText({ $gt: "" }, "title", 20), {
    code: "INVALID_INPUT",
  });
  assert.throws(() => requireText("   ", "title", 20), {
    code: "INVALID_INPUT",
  });
  assert.throws(() => requireText("x".repeat(21), "title", 20), {
    code: "INVALID_INPUT",
  });
});

test("optionalText handles undefined, allowNull, and validation", () => {
  assert.equal(optionalText(undefined, "notes", 100), undefined);
  assert.equal(
    optionalText(null, "notes", 100, { allowNull: true }),
    null,
  );
  assert.throws(() => optionalText(null, "notes", 100), {
    code: "INVALID_INPUT",
  });
  assert.equal(optionalText("  Great game  ", "notes", 100), "Great game");
});

test("optionalDate validates dates and rejects objects or invalid strings", () => {
  assert.equal(optionalDate(undefined, "releaseDate"), undefined);
  assert.equal(
    optionalDate(null, "releaseDate", { allowNull: true }),
    null,
  );

  const parsed = optionalDate("2025-05-01T00:00:00Z", "releaseDate");
  assert.ok(parsed instanceof Date);
  assert.equal(parsed.toISOString(), "2025-05-01T00:00:00.000Z");

  for (const bad of ["not-a-date", "   ", 12345, { $gt: "" }, null]) {
    assert.throws(() => optionalDate(bad, "releaseDate"), {
      code: "INVALID_INPUT",
    });
  }
});

test("optionalRating validates numbers between 1 and 10", () => {
  assert.equal(optionalRating(undefined), undefined);
  assert.equal(optionalRating(null, "rating", { allowNull: true }), null);
  assert.equal(optionalRating(8.5), 8.5);

  for (const bad of [0, 11, -1, NaN, Infinity, "8", { $gt: 1 }, null]) {
    assert.throws(() => optionalRating(bad), { code: "INVALID_INPUT" });
  }
});

test("USERNAME_PATTERN enforces lowercase 3-32 char handles", () => {
  assert.ok(USERNAME_PATTERN.test("alex.player_1-2"));
  assert.ok(!USERNAME_PATTERN.test("ab"));
  assert.ok(!USERNAME_PATTERN.test(".alex"));
  assert.ok(!USERNAME_PATTERN.test("Alex"));
  assert.ok(!USERNAME_PATTERN.test("has spaces"));
});

test("getPagination clamps limit and defaults invalid values", () => {
  assert.deepEqual(getPagination({}), { page: 1, limit: 20, skip: 0 });
  assert.deepEqual(getPagination({ page: "3", limit: "10" }), {
    page: 3,
    limit: 10,
    skip: 20,
  });
  assert.deepEqual(getPagination({ page: "-2", limit: "500" }), {
    page: 1,
    limit: 100,
    skip: 0,
  });
  assert.deepEqual(getPagination({ page: "abc", limit: "0" }), {
    page: 1,
    limit: 20,
    skip: 0,
  });
});

test("escapeRegex escapes special regex characters", () => {
  assert.equal(escapeRegex("C++ (2026)?"), "C\\+\\+ \\(2026\\)\\?");
});

test("parseFeed handles single items, strips WordPress footers, and throws on non-RSS", () => {
  assert.throws(() => parseFeed("<feed><title>Atom</title></feed>"), {
    message: "Not an RSS feed",
  });

  const singleItemRss = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <title>Single Blog</title>
      <item>
        <title><![CDATA[Halo&#8217;s Patch Notes &amp; Roadmap]]></title>
        <link>https://example.com/patch</link>
        <description><![CDATA[<p>Today, we&#8217;re excited &mdash; big update&#x21;</p><p>The post Patch Notes appeared first on Single Blog.</p>]]></description>
        <content:encoded><![CDATA[<img src="https://example.com/inline.png" />]]></content:encoded>
      </item>
    </channel></rss>`;

  const items = parseFeed(singleItemRss);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    title: "Halo’s Patch Notes & Roadmap",
    url: "https://example.com/patch",
    summary: "Today, we’re excited — big update!",
    imageUrl: "https://example.com/inline.png",
    publishedAt: undefined,
    source: "Single Blog",
  });
});

test("upgradeImageUrl swaps small news image copies for sharper versions", () => {
  // YouTube thumbnails become the 1280x720 version.
  assert.equal(
    upgradeImageUrl("https://i.ytimg.com/vi/5rDifLN376E/hqdefault.jpg"),
    "https://i.ytimg.com/vi/5rDifLN376E/maxresdefault.jpg",
  );
  assert.equal(
    upgradeImageUrl("https://img.youtube.com/vi/a-b_c/mqdefault.jpg"),
    "https://img.youtube.com/vi/a-b_c/maxresdefault.jpg",
  );

  // Xbox Wire loses only the WordPress size suffix at the end of the name.
  assert.equal(
    upgradeImageUrl(
      "https://xboxwire.thesourcemediaassets.com/sites/2/2026/12/Reveal_1920x1080_FINAL-5e6d-1024x576.jpg",
    ),
    "https://xboxwire.thesourcemediaassets.com/sites/2/2026/12/Reveal_1920x1080_FINAL-5e6d.jpg",
  );

  // PlayStation Blog asks for a 1600px-wide copy instead of the 1024px one.
  assert.equal(
    upgradeImageUrl(
      "https://blog.playstation.com/tachyon/2026/12/abc.jpeg?fit=1024%2C1024",
    ),
    "https://blog.playstation.com/tachyon/2026/12/abc.jpeg?w=1600",
  );

  // Everything else is left alone, including PlayStation originals with no
  // resize parameters and look-alike file names on other sites.
  for (const unchanged of [
    "https://blog.playstation.com/tachyon/2026/12/original.png",
    "https://live.staticflickr.com/65535/55698882991_de2d0253ff_k.jpg",
    "https://example.com/art-1024x576.jpg",
    "https://i.ytimg.com/vi/5rDifLN376E/maxresdefault.jpg",
  ]) {
    assert.equal(upgradeImageUrl(unchanged), unchanged);
  }
});

test("parseFeed returns the sharper image URL", () => {
  const rss = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <title>Video Blog</title>
      <item>
        <title>Trailer</title>
        <link>https://example.com/trailer</link>
        <media:thumbnail url="https://i.ytimg.com/vi/abc123/hqdefault.jpg" />
      </item>
    </channel></rss>`;

  assert.equal(
    parseFeed(rss)[0].imageUrl,
    "https://i.ytimg.com/vi/abc123/maxresdefault.jpg",
  );
});

test("confirmYouTubeImages falls back to hqdefault when maxresdefault is missing", async (t) => {
  // Pretend YouTube has a sharp picture for "good" only, and no answer at
  // all for "slow". No real network requests are made.
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.method, "HEAD");
    if (url.includes("/slow/")) {
      throw new DOMException("timed out", "TimeoutError");
    }
    return new Response(null, { status: url.includes("/good/") ? 200 : 404 });
  });

  const items = await confirmYouTubeImages([
    { title: "A", imageUrl: "https://i.ytimg.com/vi/good/maxresdefault.jpg" },
    {
      title: "B",
      imageUrl: "https://i.ytimg.com/vi/missing/maxresdefault.jpg",
    },
    { title: "C", imageUrl: "https://i.ytimg.com/vi/slow/maxresdefault.jpg" },
    { title: "D", imageUrl: "https://example.com/cover.jpg" },
    { title: "E" },
  ]);

  assert.deepEqual(
    items.map((item) => item.imageUrl),
    [
      "https://i.ytimg.com/vi/good/maxresdefault.jpg",
      "https://i.ytimg.com/vi/missing/hqdefault.jpg",
      "https://i.ytimg.com/vi/slow/hqdefault.jpg",
      "https://example.com/cover.jpg",
      undefined,
    ],
  );
  // Only the three YouTube pictures were checked.
  assert.equal(globalThis.fetch.mock.callCount(), 3);
});
