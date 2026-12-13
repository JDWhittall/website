import { safeUrl } from "./model.js";

const wiki = "https://www.wikidata.org/w/api.php";
const prices = "https://boardgameprices.co.uk/api/info";
const cacheKey = "gameshelf.coverCache.v1";
const hour = 60 * 60 * 1000;
let memory = {};

export function isCatalogueImage(url) {
  return /^https:\/\/d2qg6c07ydxh2f\.cloudfront\.net\/items\//.test(url);
}

async function request(endpoint, params, signal) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const response = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (response.status === 429) throw new Error("Too many searches. Please try again later.");
  if (!response.ok) throw new Error("Cover search is unavailable. Try again or paste an image URL.");
  const result = await response.json();
  if (result.error) throw new Error("The catalogue couldn’t process this search. Try a shorter title.");
  return result;
}

export async function gameIds(query, signal) {
  // A direct game link also works for titles missing from Wikidata.
  const direct = query.match(/^(?:https?:\/\/)?(?:www\.)?boardgamegeek\.com\/(?:boardgame|boardgameexpansion)\/(\d+)(?:[/?#]|$)/i)
    ?? query.match(/^bgg[: #]+(\d+)$/i);
  if (direct) return [direct[1]];
  if (/^https?:\/\//i.test(query)) throw new Error("Use a BoardGameGeek game link or search by title.");

  const title = query.replace(/\s*[:(–-]?\s*\d+(?:st|nd|rd|th) edition\)?$/i, "").trim() || query;
  const params = { format: "json", origin: "*" };
  const search = await request(wiki, {
    ...params, action: "query", list: "search", srsearch: "haswbstatement:P2339 " + title,
    srprop: "", srlimit: "8", srnamespace: "0"
  }, signal);
  const hits = search.query.search.map(hit => hit.title);
  if (!hits.length) return [];
  const { entities } = await request(wiki, {
    ...params, action: "wbgetentities", ids: hits.join("|"), props: "claims"
  }, signal);
  const ids = hits.flatMap(hit => (entities[hit]?.claims?.P2339 ?? [])
    .filter(claim => claim.rank !== "deprecated")
    .map(claim => claim.mainsnak?.datavalue?.value)
    .filter(id => /^\d+$/.test(id)));
  return [...new Set(ids)].slice(0, 12);
}

function readCache() {
  try {
    const cache = JSON.parse(localStorage.getItem(cacheKey));
    if (cache && typeof cache === "object" && !Array.isArray(cache)) return { ...cache, ...memory };
  } catch { /* Use the in-memory cache if browser storage is unavailable. */ }
  return memory;
}

function formatEdition(item) {
  const languages = [].concat(item.versions?.lang ?? []);
  const version = [].concat(item.versions?.version ?? []);
  const label = languages.map(code => code === "GB" ? "English" : code).join(" / ");
  return {
    name: item.name,
    image: item.image,
    edition: [label, ...version].filter(Boolean).join(" · "),
    english: languages.includes("GB")
  };
}

// BoardGamePrices asks clients to cache results for at least an hour. Only
// retain cover metadata, keyed by BGG ID so different searches can reuse it.
export async function lookupCovers(query, signal) {
  const ids = await gameIds(query.trim(), signal);
  const cache = readCache();
  for (const [id, entry] of Object.entries(cache)) {
    if (!(entry?.expires > Date.now()) || !Array.isArray(entry.covers)) {
      delete cache[id];
    }
  }
  const missing = ids.filter(id => !cache[id]);
  if (missing.length) {
    const { items } = await request(prices, {
      sitename: "jdwhittall.com", destination: "GB", currency: "GBP",
      preferred_language: "GB", eid: missing.join(",")
    }, signal);
    for (const id of missing) {
      const covers = items.filter(item => String(item.external_id) === id &&
        isCatalogueImage(item.image) && safeUrl(item.image)).map(formatEdition);
      cache[id] = { expires: Date.now() + hour, covers };
    }
    try {
      localStorage.setItem(cacheKey, JSON.stringify(cache));
      memory = {};
    } catch { memory = cache; }
  }

  const seen = new Set();
  return ids.flatMap(id => cache[id].covers).filter(cover => {
    if (!isCatalogueImage(cover.image) || seen.has(cover.image)) return false;
    seen.add(cover.image);
    return true;
  }).sort((a, b) => Number(b.english) - Number(a.english));
}
