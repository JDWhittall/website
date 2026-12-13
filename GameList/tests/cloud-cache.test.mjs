import test from "node:test";
import assert from "node:assert/strict";
import { loadCollection, rememberSave } from "../js/cloud-cache.js";

const first = { id: "a", name: "A", version: 1 };
const next = { id: "b", name: "B", version: 1 };
const edit = { ...first, version: 2, name: "Changed" };
const key = "gameshelf.cloud.v1.demo-gamelist.games";

function storage(rows) {
  const data = new Map();
  if (rows) data.set(key, JSON.stringify(rows));
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: name => data.get(name) ?? null,
    setItem: (name, value) => data.set(name, value)
  } });
  return data;
}

test("cold load reads documents once, unchanged reload needs only the summary", async () => {
  storage();
  assert.deepEqual(await loadCollection(key, { all: () => [first] }), [first]);
  const summary = () => ({ size: 1, versions: 1 });
  assert.deepEqual(await loadCollection(key, { summary }), [first]);
});

test("verified additions and edits patch the cache without a full download", async () => {
  storage([first]);
  const added = await loadCollection(key, {
    summary: () => ({ size: 2, versions: 2 }),
    newest: n => { assert.equal(n, 1); return [next]; }
  });
  assert.deepEqual(added, [first, next]);
  const summary = () => ({ size: 2, versions: 3 });
  assert.deepEqual(await loadCollection(key, { summary, edited: () => [edit] }), [edit, next]);
  assert.deepEqual(await loadCollection(key, { summary }), [edit, next]);
});

test("out-of-order additions and racing edits fall back to authoritative data", async () => {
  storage([first]);
  const fresh = await loadCollection(key, {
    summary: () => ({ size: 2, versions: 2 }),
    newest: () => [first], all: () => [first, next]
  });
  assert.deepEqual(fresh, [first, next]);
  const newer = { ...edit, version: 3 };
  const raced = await loadCollection(key, {
    summary: () => ({ size: 2, versions: 3 }),
    edited: () => [newer], all: () => [newer, next]
  });
  assert.deepEqual(raced, [newer, next]);
});

test("committed saves patch only their record and preserve newer changes", async () => {
  storage([first]);
  rememberSave(key, edit);
  rememberSave(key, next);
  rememberSave(key, first);
  const summary = () => ({ size: 2, versions: 3 });
  assert.deepEqual(await loadCollection(key, { summary }), [edit, next]);
  await assert.rejects(loadCollection(key, { summary: async () => { throw Error("offline"); } }), /offline/);
});

test("unavailable or corrupt storage cannot prevent loading from the server", async () => {
  const data = storage();
  data.set(key, "invalid");
  const source = { all: () => [first] };
  assert.deepEqual(await loadCollection(key, source), [first]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw Error("blocked"); } });
  assert.deepEqual(await loadCollection(key, source), [first]);
  rememberSave(key, edit);
});
