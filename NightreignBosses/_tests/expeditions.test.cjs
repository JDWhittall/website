const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");

// Run the same plain scripts used by GitHub Pages, without loading Firebase.
const code = ["tracker.js", "expeditions.js"]
  .map(file => fs.readFileSync(path.join(__dirname, "..", file), "utf8")).join("\n");
const { validState, edit, depthOf, progressFor, rotationWeek, summarize } =
  vm.runInNewContext(code + "\n({ validState, edit, depthOf, progressFor, rotationWeek, summarize })", { structuredClone });

const base = {
  clears: ["100000", ...Array(9).fill("000000")],
  picks: [2, 3, -2, -2, -2, -2], locks: [true, false, false, false, false, false],
  unique: true, roll: 7,
};
const run = { kind: "run", id: 1, depth: 2, boss: 0, win: true, ed: true,
  team: [{ player: 0, pick: 2, rating: 2000 }, { player: 1, pick: 3, rating: 1000 }] };
const save = (state, entry, previous) => edit(state, { type: "journal", entry, previous });

test("existing saves load without migration and the shuffle retains their locks", () => {
  assert.ok(validState(base));
  const state = edit(save(base, run), { type: "roll" });
  assert.equal(state.roll, 8);
  assert.equal(state.picks[0], 2);
  assert.notEqual(state.picks[1], 2);
  assert.equal(progressFor(state).normal[0][0], 1);
  assert.equal(progressFor(state).runs.length, 1);
  assert.equal(base.events, undefined);
});

test("rating boundaries and weekly rollover", () => {
  const scores = [0, 999, 1000, 1999, 2000, 3999, 4000, 5999, 6000, 9999];
  assert.deepEqual(scores.map(depthOf), [1,1,2,2,3,3,4,4,5,5]);
  const reset = Date.parse("2026-12-17T01:00:00Z");
  assert.equal(rotationWeek(reset), rotationWeek(reset - 1) + 1);
});

test("a Deep Everdark win counts on two boards but once in statistics", () => {
  const progress = progressFor(save(base, run));
  for (const p of [0, 1]) {
    assert.equal(progress.everdark[0][p], 1);
    assert.equal(progress.deep[p][0][1], 2);
  }
  assert.equal(progress.normal[0][1], 0);
  assert.equal(progress.everdark[0][2], 0);
  assert.equal(summarize(progress.runs).wins, 1);
  assert.equal(summarize(progress.runs).teams[0].count, 1);
});

test("losses retain best rating, edits replay in place and stale edits are rejected", () => {
  const loss = { ...run, id: 2, win: false, ed: false, boss: -1, team: [{ player: 0, pick: 1, rating: 1500 }] };
  const state = save(save(base, run), loss);
  let p = progressFor(state);
  assert.equal(p.ratings[0].current, 1500);
  assert.equal(p.ratings[0].peak, 2000);
  assert.equal(p.ratings[1].current, 1000);
  assert.equal(summarize(p.runs).enemies.length, 1);
  const changed = save(state, { ...run, boss: 7 }, run);
  assert.throws(() => save(changed, null, run), /changed/);
  p = progressFor(save(changed, null, loss));
  assert.equal(p.ratings[0].current, 2000);
  assert.equal(p.everdark[0][0], 0);
  assert.equal(p.everdark[7][0], 1);
});

test("simultaneous changes remain independently editable on retry", () => {
  const mark = { kind: "mark", id: run.id, depth: 2, boss: 3, player: 0, value: 1, ed: false };
  const state = save(save(base, run), mark);
  assert.ok(validState(state));
  assert.equal(mark.id, run.id);
  assert.notEqual(state.events[1].id, run.id);
  assert.equal(progressFor(save(state, null, run)).deep[0][3][1], 1);
  assert.equal(progressFor(save(state, null, state.events[1])).runs.length, 1);
});

test("manual corrections never add runs and survive edits to earlier logs", () => {
  const mark = { kind: "mark", id: 2, depth: 2, boss: 0, player: 0, value: 0, ed: false };
  const state = save(save(base, run), mark);
  const p = progressFor(save(state, null, run));
  assert.equal(p.runs.length, 0);
  assert.equal(p.normal[0][0], 1);
  assert.equal(p.deep[0][0][1], 0);
  assert.equal(p.ratings[0].current, 0);
});

test("invalid participants, bosses, variants and ratings cannot enter shared history", () => {
  for (const bad of [{ depth: 1 }, { boss: 9 }, { boss: -1 }, { depth: 6 }, { team: [] },
    { team: [run.team[0],run.team[0]] }, { team: [{ player: 7, pick: 1 }] },
    { team: [{ player: 0, pick: 1, rating: -1 }] }]) {
    assert.throws(() => save(base, { ...run, ...bad }));
  }
});

test("repeated clears, defeats, player usage and streaks", () => {
  let s = base;
  for (const [i, win] of [true, false, true, true].entries()) {
    s = save(s, { ...run, id: i + 1, win });
  }
  const progress = progressFor(s);
  assert.equal(progress.deep[0][0][1], 2);
  const summary = summarize(progress.runs);
  assert.equal(summary.wins, 3);
  assert.equal(summary.count, 4);
  assert.equal(summary.longest, 2);
  assert.equal(summary.enemies[0].wins, 3);
  assert.equal(summarize(progress.runs, 0).characters[0].count, 4);
  assert.equal(summarize(progress.runs, 0).characters[1].count, 0);
});
