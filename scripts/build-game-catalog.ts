import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import type { Game } from "../src/lib/games";
import { canEmbedGame } from "../src/lib/game-embed";
import { normalizeMacVGEntry, type MacVGEntry } from "../src/lib/macvg-catalog";
import {
  CATALOG_PAGE_SIZE,
  categoryCollection,
  gameShardKey,
  slugifyCatalogValue,
  toCatalogSummary,
  type CatalogCategory,
  type CatalogCollectionInfo,
  type CatalogGameSummary,
  type CatalogManifest,
  type SearchIndexEntry,
} from "../src/lib/catalog-shared";

type FeedEntry = {
  id: string;
  title: string;
  description?: string;
  instructions?: string;
  url: string;
  category?: string;
  tags?: string;
  thumb?: string;
  width?: string;
  height?: string;
};

const FEED_PAGE_SIZE = 5000;
const MAX_FEED_PAGES = 20;
const CACHE_DIRECTORY = "/tmp/fresh-games-catalog-source";
const OUTPUT_DIRECTORY = path.resolve("public/data");

function cleanText(value: string | undefined) {
  return (value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isAllowedEmbed(value: string) {
  return canEmbedGame({ provider: "GameMonetize", embedUrl: value });
}

function normalizeFeedEntry(entry: FeedEntry): Game | null {
  const title = cleanText(entry.title);
  const slug = slugifyCatalogValue(title);
  const embedUrl = entry.url?.trim() ?? "";
  if (!title || !slug || !isAllowedEmbed(embedUrl)) return null;

  const width = Number(entry.width ?? 0);
  const height = Number(entry.height ?? 0);
  const thumbnail = entry.thumb?.startsWith("https://") ? entry.thumb : null;
  const tags = (entry.tags ?? "")
    .split(",")
    .map((tag) => cleanText(tag))
    .filter(Boolean)
    .slice(0, 30);

  return {
    slug,
    title,
    category: cleanText(entry.category) || "Arcade",
    thumbnail,
    provider: "GameMonetize",
    embedUrl,
    description: cleanText(entry.description),
    instructions: cleanText(entry.instructions) || "Use the controls shown inside the game.",
    devices: "Desktop and mobile browsers; controls vary by game",
    orientation: height > width ? "Portrait" : "Landscape",
    tags,
  };
}

async function fetchFeedPage(page: number): Promise<FeedEntry[]> {
  await mkdir(CACHE_DIRECTORY, { recursive: true });
  const cacheFile = path.join(CACHE_DIRECTORY, `page-${page}.json`);
  if (process.env["CATALOG_REFRESH"] !== "1") {
    try {
      return JSON.parse(await readFile(cacheFile, "utf8")) as FeedEntry[];
    } catch {
      // A missing cache entry is fetched below.
    }
  }

  const endpoint = `https://gamemonetize.com/feed.php?format=0&num=${FEED_PAGE_SIZE}&page=${page}`;
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let retryDelay = attempt * 10_000;
    try {
      const response = await fetch(endpoint, {
        headers: { "User-Agent": "FreshGamesCatalogBuilder/1.0" },
        signal: AbortSignal.timeout(90_000),
      });
      if (response.status === 429) {
        retryDelay = Number(response.headers.get("Retry-After") ?? 0) * 1000 || retryDelay;
      }
      if (!response.ok) throw new Error(`Feed page ${page} returned ${response.status}`);
      const data = (await response.json()) as FeedEntry[];
      if (!Array.isArray(data)) throw new Error(`Feed page ${page} was not an array`);
      await writeFile(cacheFile, JSON.stringify(data));
      return data;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, retryDelay));
    }
  }
  throw lastError;
}

async function writeJson(relativePath: string, value: unknown) {
  const destination = path.join(OUTPUT_DIRECTORY, relativePath);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, JSON.stringify(value));
}

function matchesSeason(game: Game, season: "christmas" | "winter") {
  const text = [game.title, game.category, game.description ?? "", ...(game.tags ?? [])]
    .join(" ")
    .toLowerCase();
  const patterns = season === "christmas"
    ? ["christmas", "xmas", "santa", "grinch", "holiday"]
    : ["winter", "snow", "ice", "christmas", "xmas", "santa"];
  return patterns.some((pattern) => text.includes(pattern));
}

const games = new Map<string, Game>();
const embedUrls = new Set<string>();

let feedEntries = 0;
let skippedEntries = 0;
let reachedFeedEnd = false;

if (process.env["CATALOG_FROM_EXISTING"] === "1") {
  // Rebuild locally without downloading the entire feed again; preserve feed order and slugs.
  const stored = new Map<string, Game>();
  for (const filename of await readdir(path.join(OUTPUT_DIRECTORY, "games"))) {
    const shard = JSON.parse(await readFile(path.join(OUTPUT_DIRECTORY, "games", filename), "utf8")) as Record<string, Game>;
    for (const game of Object.values(shard)) {
      if (game.provider === "GameMonetize" && game.embedUrl && isAllowedEmbed(game.embedUrl)) stored.set(game.slug, game);
    }
  }
  const index = JSON.parse(await readFile(path.join(OUTPUT_DIRECTORY, "catalog/search-index.json"), "utf8")) as SearchIndexEntry[];
  for (const [slug] of index) {
    const game = stored.get(slug);
    if (game) games.set(slug, game);
  }
  reachedFeedEnd = true;
}

for (let page = 1; page <= MAX_FEED_PAGES && !reachedFeedEnd; page += 1) {
  const entries = await fetchFeedPage(page);
  let newOnPage = 0;
  console.log(`Feed page ${page}: ${entries.length} records`);

  for (const entry of entries) {
    feedEntries += 1;
    const game = normalizeFeedEntry(entry);
    if (!game || embedUrls.has(game.embedUrl ?? "")) {
      skippedEntries += 1;
      continue;
    }

    let slug = game.slug;
    if (games.has(slug)) slug = `${slug}-${entry.id}`;
    if (games.has(slug)) {
      skippedEntries += 1;
      continue;
    }

    games.set(slug, { ...game, slug });
    embedUrls.add(game.embedUrl ?? "");
    newOnPage += 1;
  }

  reachedFeedEnd = entries.length < FEED_PAGE_SIZE || newOnPage === 0;
}

// Fetch before replacing outputs: an unavailable source must not destroy the saved catalog.
const macvgResponse = await fetch("https://raw.githubusercontent.com/Mac-Web/macvg-v2/main/public/games.json", {
  signal: AbortSignal.timeout(60_000),
});
if (!macvgResponse.ok) throw new Error(`MacVG feed returned ${macvgResponse.status}`);
const macvgFeed = await macvgResponse.json() as { games: MacVGEntry[] };
if (!Array.isArray(macvgFeed.games) || macvgFeed.games.length === 0) throw new Error("MacVG feed is empty or invalid");
const existingEmbeds = new Set([...games.values()].map((game) => game.embedUrl));
const macvgGames: Game[] = [];
for (const entry of macvgFeed.games) {
  const game = normalizeMacVGEntry(entry);
  if (!game || existingEmbeds.has(game.embedUrl)) continue;
  // Keep existing game addresses intact when two providers use the same title.
  let slug = games.has(game.slug) ? `${game.slug}-macvg` : game.slug;
  if (games.has(slug)) slug = `${slug}-${entry.id}`;
  if (games.has(slug)) continue;
  const imported = { ...game, slug };
  games.set(slug, imported);
  macvgGames.push(imported);
  existingEmbeds.add(game.embedUrl);
}
// New additions are discoverable immediately, without changing the page layout.
const macvgSlugs = new Set(macvgGames.map((game) => game.slug));
const allGames = [...macvgGames, ...[...games.values()].filter((game) => !macvgSlugs.has(game.slug))];
console.log(`MacVG imported: ${macvgGames.length} of ${macvgFeed.games.length} records`);
if (allGames.length === 0) throw new Error("Catalog generation returned no eligible games");

await rm(path.join(OUTPUT_DIRECTORY, "catalog"), { recursive: true, force: true });
await rm(path.join(OUTPUT_DIRECTORY, "games"), { recursive: true, force: true });

const collections = new Map<string, Game[]>();
collections.set("all", allGames);
collections.set("christmas", allGames.filter((game) => matchesSeason(game, "christmas")));
collections.set("winter", allGames.filter((game) => matchesSeason(game, "winter")));

const categoryGroups = new Map<string, Game[]>();
for (const game of allGames) {
  const group = categoryGroups.get(game.category) ?? [];
  group.push(game);
  categoryGroups.set(game.category, group);
}
for (const [category, categoryGames] of categoryGroups) {
  collections.set(categoryCollection(category), categoryGames);
}

const collectionInfo: Record<string, CatalogCollectionInfo> = {};
for (const [collection, collectionGames] of collections) {
  const totalPages = Math.max(1, Math.ceil(collectionGames.length / CATALOG_PAGE_SIZE));
  collectionInfo[collection] = { total: collectionGames.length, totalPages };
  for (let page = 1; page <= totalPages; page += 1) {
    const start = (page - 1) * CATALOG_PAGE_SIZE;
    const items: CatalogGameSummary[] = collectionGames
      .slice(start, start + CATALOG_PAGE_SIZE)
      .map(toCatalogSummary);
    await writeJson(`catalog/browse/${collection}/${page}.json`, {
      items,
      page,
      total: collectionGames.length,
      totalPages,
    });
  }
}

const categories: CatalogCategory[] = [...categoryGroups.entries()]
  .map(([name, categoryGames]) => ({
    name,
    slug: slugifyCatalogValue(name),
    collection: categoryCollection(name),
    count: categoryGames.length,
  }))
  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

const shards = new Map<string, Record<string, Game>>();
const searchIndex: SearchIndexEntry[] = [];
for (const game of allGames) {
  const shard = shards.get(gameShardKey(game.slug)) ?? {};
  shard[game.slug] = game;
  shards.set(gameShardKey(game.slug), shard);
  searchIndex.push([game.slug, game.title, game.category, game.thumbnail ?? ""]);
}
for (const [shard, shardGames] of shards) {
  await writeJson(`games/${shard}.json`, shardGames);
}

const manifest: CatalogManifest = {
  generatedAt: new Date().toISOString(),
  total: allGames.length,
  categories,
  collections: collectionInfo,
};
await writeJson("catalog/manifest.json", manifest);
await writeJson("catalog/search-index.json", searchIndex);

console.log(`Catalog complete: ${allGames.length} unique playable games`);
console.log(`Feed records read: ${feedEntries}; skipped or duplicate: ${skippedEntries}`);
console.log(`Browse collections: ${collections.size}; detail shards: ${shards.size}`);
console.log(`Christmas: ${collectionInfo["christmas"]?.total ?? 0}; Winter: ${collectionInfo["winter"]?.total ?? 0}`);
console.log(`Reached feed end: ${reachedFeedEnd}`);
