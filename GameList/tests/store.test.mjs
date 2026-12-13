import test from "node:test";
import assert from "node:assert/strict";
import { saveLocal as save, browserCopy } from "../js/store.js";

test("local writes survive reloads and preserve other tabs' changes", async () => {
  const records = new Map();
  Object.defineProperty(globalThis, "localStorage", { value: {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value)
  }, configurable: true });
  const empty = { profiles: [], games: [] };
  const first = { id: "a", name: "Jo", version: 1 };
  const second = { id: "b", name: "Lee", version: 1 };
  await save("profiles", first, empty);
  await save("profiles", second, empty);
  const edited = { ...first, name: "Joe", version: 2 };
  await save("profiles", edited, empty);
  await assert.rejects(save("profiles", edited, empty), /Someone else/);
  assert.deepEqual(browserCopy().profiles, [edited, second]);
});
