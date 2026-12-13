import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The emulator accepts unsigned test identities. Only send them to loopback.
const project = "demo-gamelist";
const root = "projects/" + project + "/databases/(default)/documents";
const endpoint = "http://127.0.0.1:8787/v1/" + root;
const { games, profiles } = JSON.parse(readFileSync(new URL("../library.json", import.meta.url)));
const encode = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
function identity(provider) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: "test-editor", aud: project, iss: "https://securetoken.google.com/" + project,
    iat: now, exp: now + 3600, auth_time: now, firebase: { sign_in_provider: provider } };
  return "Bearer " + encode({ alg: "none" }) + "." + encode(claims) + ".";
}

function value(v) {
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  return typeof v === "number" ? { integerValue: v } : { stringValue: v };
}
function write(collection, { id, ...record }) {
  const fields = Object.fromEntries(Object.entries(record).map(([k, v]) => [k, value(v)]));
  return { update: { name: root + "/" + collection + "/" + id, fields } };
}
async function commit(writes, status, provider = "google.com") {
  const headers = { "Content-Type": "application/json" };
  if (provider) headers.Authorization = identity(provider);
  const response = await fetch(endpoint + ":commit", { method: "POST", headers, body: JSON.stringify({ writes }) });
  assert.equal(response.status, status, await response.text());
}

test("Firestore permits public browsing and only valid Google edits", { skip: !process.env.TEST_FIRESTORE }, async () => {
  const suffix = "-" + Date.now();
  const owner = { ...profiles[0], id: profiles[0].id + suffix };
  const game = { ...games[0], id: games[0].id + suffix };
  const create = write("profiles", owner);
  await commit([create], 403, null);
  await commit([create], 403, "password");
  await commit([
    ...profiles.map(p => write("profiles", { ...p, id: p.id + suffix })),
    ...games.map(g => write("games", { ...g, id: g.id + suffix, parentId: g.parentId ? g.parentId + suffix : "",
      ownerIds: g.ownerIds.map(id => id + suffix) }))
  ], 200);
  assert.equal((await fetch(endpoint + "/games/" + game.id)).status, 200);
  const edit = write("games", { ...game, version: 2, name: "Edited", ownerIds: [owner.id] });
  await commit([edit], 200);
  await commit([edit], 403);
  await commit([write("profiles", { ...owner, version: 2, name: "   " })], 403);
  await commit([write("games", { ...game, version: 3, scoreSheet: "javascript:alert(1)" })], 403);
  await commit([{ delete: create.update.name }], 403);
});
