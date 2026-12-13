import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { checkVersion, matches, range, safeUrl, sortGames } from "../js/model.js";

const { games, profiles } = JSON.parse(readFileSync(new URL("../library.json", import.meta.url)));
test("snapshot keeps owners, base games and local images", () => {
  assert.equal(games.length, 20);
  assert.equal(games.filter(g => g.parentId).length, 6);
  assert.equal(profiles.length, 3);
  assert.equal(new Set(games.map(g => g.id)).size, games.length);
  for (const g of games) {
    assert.ok(g.ownerIds.length && g.ownerIds.every(id => profiles.some(p => p.id === id)));
    if (g.parentId) assert.ok(games.some(b => b.id === g.parentId && !b.parentId));
    assert.ok(range(g.players) && range(g.playtime));
    assert.ok(Number.isInteger(g.createdAt));
  }
  for (const path of [...games.map(g => g.imageUrl), ...profiles.map(p => p.avatarUrl)]) {
    assert.ok(safeUrl(path, true) && existsSync(new URL("../" + path, import.meta.url)));
  }
});
test("range is inclusive, supports single numbers and rejects reversed values", () => {
  assert.deepEqual(range("1"), { min: 1, max: 1 });
  assert.deepEqual(range("2 – 5"), { min: 2, max: 5 });
  for (const value of ["", "4-2", "0", "1-2-3", "2a"]) assert.equal(range(value), null);
});
test("search combines owner, time, genre and player filters", () => {
  const query = { search: " JoEL ", players: "4", time: "120", genre: "Strategy", owner: "whittalls" };
  const game = games.find(g => g.id === "catan");
  assert.ok(matches(game, query, profiles));
  for (const change of [{ time: "90" }, { players: "2" }, { genre: "Party" }, { owner: "nobody" }]) {
    assert.equal(matches(game, { ...query, ...change }, profiles), false);
  }
  assert.equal(sortGames([...games], "shelf")[0].id, "catan");
});
test("links cannot execute script or access arbitrary local paths", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,x", "//example.org", "../test", "http://example.org"]) {
    assert.equal(safeUrl(url, true), "");
  }
  assert.equal(safeUrl("https://example.org/game"), "https://example.org/game");
});
test("edits must follow the latest version", () => {
  checkVersion(undefined, { version: 1 });
  checkVersion({ version: 1 }, { version: 2 });
  assert.throws(() => checkVersion({ version: 2 }, { version: 2 }));
});
