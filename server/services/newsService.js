// Fetches official gaming news and converts it into one consistent shape for
// our client.
//
// The news comes from RSS feeds: small XML files that blogs publish with their
// latest articles. They are free and need no API key or account. The default
// feeds are the official PlayStation, Xbox, and Steam blogs (see
// DEFAULT_NEWS_FEEDS in utils/constants.js). NEWS_FEED_URLS can replace them.
//
// Why go through our server instead of reading the feeds from React?
//   - Browsers block a page from reading another site's feed (CORS).
//   - The client depends only on OUR format, so changing the feeds later means
//     changing this one file.
//   - We can cache the result, so the blogs are not contacted on every visit.

import { XMLParser } from "fast-xml-parser";
import { ApiError } from "../utils/ApiError.js";
import { DEFAULT_NEWS_FEEDS } from "../utils/constants.js";

const FEED_TIMEOUT_MS = 7000;
// How long a fetched result is reused before the feeds are contacted again.
const CACHE_MINUTES = 10;
const MAX_ITEMS = 30;
const MAX_SUMMARY_LENGTH = 280;
// How long to wait when checking that a sharper YouTube thumbnail exists.
const IMAGE_CHECK_TIMEOUT_MS = 3000;
const YOUTUBE_IMAGE_HOSTS = ["i.ytimg.com", "img.youtube.com"];

const parser = new XMLParser({
  // Keep attributes such as <enclosure url="...">; they are read as "@_url".
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  // Leave values as text. Otherwise a title like "2077" becomes a number.
  parseTagValue: false,
  // Feeds mark some text as HTML; decode entities such as &amp; and &#8230;.
  htmlEntities: true,
});

// The most recent result: { key, expiresAt, items }. `key` is the feed list it
// was built from, so changing NEWS_FEED_URLS never serves the old feeds' news.
let cache = null;

// Returns the value as a URL string only if it is a normal web link.
// News content comes from a third party, and the client will turn these values
// into <a href> and <img src>. Dropping anything that is not http(s) keeps out
// harmful links such as "javascript:...".
function safeUrl(value) {
  if (typeof value !== "string") {
    return undefined;
  }

  try {
    const url = new URL(value.trim()); // throws if the text is not a valid URL
    return ["http:", "https:"].includes(url.protocol)
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

// The parser returns plain text for <title>Hi</title>, but an object for a tag
// with attributes (<guid isPermaLink="false">x</guid> -> { "#text": "x" }).
function textOf(value) {
  if (typeof value === "string") {
    return value;
  }
  return typeof value?.["#text"] === "string" ? value["#text"] : "";
}

// Decodes HTML entities that fast-xml-parser leaves untouched inside CDATA
// sections (for example "we&#8217;re" or "&amp;" in WordPress RSS feeds).
const NAMED_HTML_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  mdash: "—",
  ndash: "–",
  hellip: "…",
};

function decodeHtmlEntities(value) {
  return value.replace(
    /&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi,
    (match, dec, hex, named) => {
      if (dec) {
        const codePoint = Number.parseInt(dec, 10);
        return codePoint >= 0 && codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : match;
      }
      if (hex) {
        const codePoint = Number.parseInt(hex, 16);
        return codePoint >= 0 && codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : match;
      }
      return NAMED_HTML_ENTITIES[named.toLowerCase()] ?? match;
    },
  );
}

// Feed descriptions contain HTML. The client shows the summary as plain text,
// so remove the tags, decode entities, tidy the spacing, and shorten long ones.
function toSummary(html) {
  const text = decodeHtmlEntities(html.replace(/<[^>]*>/g, " "))
    // WordPress feeds end with "The post <title> appeared first on <site>."
    .replace(/\s*The post .* appeared first on .*$/s, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) {
    return undefined;
  }
  return text.length > MAX_SUMMARY_LENGTH
    ? `${text.slice(0, MAX_SUMMARY_LENGTH - 1).trimEnd()}…`
    : text;
}

// Feeds often link a small copy of an article's picture, which looks blurry
// once the news panel stretches it. These sites keep a sharper version at a
// predictable address, so ask for that instead. Any other URL comes back
// unchanged. Exported so the tests can check it.
export function upgradeImageUrl(value) {
  const url = new URL(value);

  if (YOUTUBE_IMAGE_HOSTS.includes(url.hostname)) {
    // Video thumbnails: hqdefault is 480x360 with black bars above and below;
    // maxresdefault is 1280x720. A few videos have no maxresdefault, which
    // confirmYouTubeImages below checks for.
    url.pathname = url.pathname.replace(
      /^(\/vi\/[\w-]+\/)(?:default|mqdefault|hqdefault|sddefault)\.jpg$/,
      "$1maxresdefault.jpg",
    );
  } else if (url.hostname === "xboxwire.thesourcemediaassets.com") {
    // Xbox Wire runs on WordPress, which adds the copy's size to the file name
    // ("art-1024x576.jpg"). Without it, the address is the original upload.
    url.pathname = url.pathname.replace(/-\d+x\d+(\.\w+)$/, "$1");
  } else if (
    url.hostname === "blog.playstation.com" &&
    url.pathname.startsWith("/tachyon/") &&
    url.search
  ) {
    // The PlayStation Blog resizes images on the fly from the query string
    // (?fit=1024,1024). Ask for a copy 1600 pixels wide instead.
    url.search = "?w=1600";
  }

  return url.toString();
}

// Feeds attach a picture in different ways. Try the common ones in turn, then
// fall back to the first <img> inside the article's HTML.
function findImage(item) {
  const first = (value) => (Array.isArray(value) ? value[0] : value);
  const candidates = [
    first(item.enclosure)?.["@_type"]?.startsWith("image/")
      ? first(item.enclosure)["@_url"]
      : undefined,
    first(item["media:content"])?.["@_url"],
    first(item["media:thumbnail"])?.["@_url"],
    /<img[^>]+src=["']([^"']+)["']/i.exec(
      textOf(item["content:encoded"]) || textOf(item.description),
    )?.[1],
  ];

  for (const candidate of candidates) {
    const url = safeUrl(candidate);
    if (url) {
      return upgradeImageUrl(url);
    }
  }
  return undefined;
}

// Converts one RSS document (as text) into our article shape. Exported so the
// tests can check it without contacting a real feed.
// `sourceName` labels the articles; without it the feed's own title is used.
// Throws if the text is not an RSS feed.
export function parseFeed(xml, sourceName) {
  const channel = parser.parse(xml)?.rss?.channel;
  if (!channel) {
    throw new Error("Not an RSS feed");
  }

  const source = sourceName || textOf(channel.title).trim() || undefined;
  // A feed with a single article is parsed as one object, not an array.
  const items = [channel.item ?? []].flat();

  // flatMap lets us skip an unusable entry by returning [] and keep a good one
  // by returning [article].
  return items.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }
    // An article without a title or a safe link is no use to the news panel.
    const title = decodeHtmlEntities(textOf(item.title)).trim();
    const url = safeUrl(textOf(item.link));
    if (!title || !url) {
      return [];
    }

    const published = new Date(textOf(item.pubDate));
    return [
      {
        title,
        url,
        summary: toSummary(textOf(item.description)),
        imageUrl: findImage(item),
        // ISO format ("2026-11-13T17:00:13.000Z"), like every other date the
        // API returns. Left out if the feed's date cannot be read.
        publishedAt: Number.isNaN(published.getTime())
          ? undefined
          : published.toISOString(),
        source,
      },
    ];
  });
}

// Reads the list of feeds from NEWS_FEED_URLS, or uses the defaults.
// Returns an array of { url, source }, where source may be undefined.
function configuredFeeds() {
  const raw = process.env.NEWS_FEED_URLS;
  if (!raw || !raw.trim()) {
    return DEFAULT_NEWS_FEEDS;
  }

  const feeds = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      let url;
      try {
        url = new URL(value);
      } catch {
        throw new ApiError(
          503,
          "NEWS_PROVIDER_NOT_CONFIGURED",
          "NEWS_FEED_URLS must be a comma-separated list of URLs",
        );
      }
      // Require HTTPS so nobody between us and the blog can alter the news.
      // Plain HTTP is allowed only for a feed on this machine (the tests).
      if (
        url.protocol !== "https:" &&
        !(
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(url.hostname)
        )
      ) {
        throw new ApiError(
          503,
          "NEWS_PROVIDER_NOT_CONFIGURED",
          "NEWS_FEED_URLS must use HTTPS",
        );
      }
      return { url: url.toString() };
    });

  if (feeds.length === 0) {
    throw new ApiError(
      503,
      "NEWS_PROVIDER_NOT_CONFIGURED",
      "NEWS_FEED_URLS must be a comma-separated list of URLs",
    );
  }

  return feeds;
}

// upgradeImageUrl asks YouTube for each video's maxresdefault picture, but a
// few videos do not have one. Check each of those once (the result is cached
// with the news) and fall back to hqdefault, which every video has.
// Exported so the tests can check it.
export async function confirmYouTubeImages(items) {
  return Promise.all(
    items.map(async (item) => {
      if (
        !item.imageUrl ||
        !YOUTUBE_IMAGE_HOSTS.includes(new URL(item.imageUrl).hostname) ||
        !item.imageUrl.endsWith("/maxresdefault.jpg")
      ) {
        return item;
      }

      try {
        const response = await fetch(item.imageUrl, {
          method: "HEAD",
          signal: AbortSignal.timeout(IMAGE_CHECK_TIMEOUT_MS),
        });
        if (response.ok) {
          return item;
        }
      } catch {
        // No answer in time: use the thumbnail we know exists.
      }

      return {
        ...item,
        imageUrl: item.imageUrl.replace(
          /\/maxresdefault\.jpg$/,
          "/hqdefault.jpg",
        ),
      };
    }),
  );
}

async function fetchFeed(feed) {
  const response = await fetch(feed.url, {
    headers: { accept: "application/rss+xml, application/xml, text/xml" },
    // Give up on a slow feed rather than leaving our own client waiting.
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Feed responded with ${response.status}`);
  }
  return parseFeed(await response.text(), feed.source);
}

// Returns an array of { title, url, summary, imageUrl, publishedAt, source },
// newest first. Throws an ApiError with a 5xx status when no news is available:
//   503 - NEWS_FEED_URLS is set to something unusable
//   502 - every feed failed or returned something that is not a feed
//   504 - every feed failed and at least one did not answer in time
export async function getGamingNews() {
  const feeds = configuredFeeds();
  const key = feeds.map((feed) => feed.url).join(",");

  if (cache?.key === key && cache.expiresAt > Date.now()) {
    return cache.items;
  }

  // Ask all feeds at once. allSettled waits for every one and reports each as
  // "fulfilled" or "rejected", so one broken blog does not hide the others.
  const results = await Promise.allSettled(feeds.map(fetchFeed));
  const succeeded = results.filter((result) => result.status === "fulfilled");

  if (succeeded.length === 0) {
    // Old news is better than an error, so reuse the last result if we have one.
    if (cache?.key === key) {
      return cache.items;
    }
    const timedOut = results.some(
      (result) => result.reason?.name === "TimeoutError",
    );
    throw new ApiError(
      timedOut ? 504 : 502,
      "NEWS_PROVIDER_ERROR",
      "Gaming news could not be loaded",
    );
  }

  const items = await confirmYouTubeImages(
    succeeded
      .flatMap((result) => result.value)
      // Newest first. Articles without a date go last.
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .slice(0, MAX_ITEMS),
  );

  cache = {
    key,
    expiresAt: Date.now() + CACHE_MINUTES * 60 * 1000,
    items,
  };
  return items;
}
