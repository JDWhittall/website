import test from "node:test";
import assert from "node:assert/strict";
import { gameIds, lookupCovers } from "../js/covers.js";

test("direct game and expansion links skip the title search", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected network request"));
  assert.deepEqual(await gameIds("https://boardgamegeek.com/boardgame/13/catan"), ["13"]);
  assert.deepEqual(await gameIds("boardgamegeek.com/boardgameexpansion/926/"), ["926"]);
  assert.deepEqual(await gameIds("bgg:13"), ["13"]);
  await assert.rejects(gameIds("https://example.org/boardgame/13"), /BoardGameGeek/);
});

test("title search keeps distinct artwork and reuses cached editions by ID", async t => {
  const image = "https://d2qg6c07ydxh2f.cloudfront.net/items/";
  const claim = value => ({ mainsnak: { datavalue: { value } } });
  const original = { external_id: 68448, name: "7 Wonders", image: image + "one.jpg" };
  const second = { ...original, image: image + "two.jpg", versions: { lang: ["GB"], version: ["Second Edition"] } };
  const fetch = t.mock.method(globalThis, "fetch", async url => {
    const params = url.searchParams;
    if (params.get("action") === "query") {
      assert.equal(params.get("srsearch"), "haswbstatement:P2339 7 Wonders");
      return Response.json({ query: { search: [{ title: "Q1" }] } });
    }
    if (params.get("action") === "wbgetentities") {
      assert.equal(params.get("ids"), "Q1");
      return Response.json({ entities: { Q1: { claims: {
        P2339: [claim("68448"), claim("68448"), { ...claim("13"), rank: "deprecated" }]
      } } } });
    }
    assert.equal(params.get("eid"), "68448");
    return Response.json({ items: [
      original, second, original, { ...original, image: null },
      { ...original, image: "https://example.org/placeholder.jpg" },
      { ...original, external_id: 13, image: image + "other.jpg" }
    ] });
  });
  const results = await lookupCovers("7 Wonders (2nd Edition)");
  assert.deepEqual(results.map(item => item.image), [second.image, original.image]);
  assert.equal(results[0].edition, "English · Second Edition");
  assert.deepEqual(await lookupCovers("bgg:68448"), results);
  assert.equal(fetch.mock.callCount(), 3);
});

test("an unmatched title skips the catalogue request", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ query: { search: [] } }));
  assert.deepEqual(await lookupCovers("Unknown game"), []);
  assert.equal(fetch.mock.callCount(), 1);
});

test("cancelled and rate-limited requests leave the search available to retry", async t => {
  const controller = new AbortController();
  controller.abort();
  const fetch = t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    signal?.throwIfAborted();
    return new Response(null, { status: 429 });
  });
  await assert.rejects(lookupCovers("bgg:123", controller.signal), { name: "AbortError" });
  await assert.rejects(lookupCovers("bgg:123"), /Too many searches/);
  assert.equal(fetch.mock.callCount(), 2);
});
