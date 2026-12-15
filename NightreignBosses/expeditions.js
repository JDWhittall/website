"use strict";

const everdarkCount = 8;
const depthNames = ["I", "II", "III", "IV", "V"];
const thresholds = [0, 1000, 2000, 4000, 6000];
const lastBoss = bosses.length - 1;
const maxRating = 9999;
const depthOf = rating => thresholds.filter(min => rating >= min).length;
const modeOf = run => run.depth ? "deep" : run.ed ? "everdark" : "normal";
const eligible = (boss, depth) => boss >= 0 && boss < everdarkCount && depth !== 1;
const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const isPlayer = n => inRange(n, 0, players.length - 1);
const isRating = n => inRange(n, 0, maxRating);

// Thursday at 01:00 UTC. A rotation is only shown for the week it was entered.
function rotationWeek(time = Date.now()) {
  return Math.floor((time - 3600000) / 604800000);
}

function validEntry(entry) {
  if (!entry || !inRange(entry.id, 1, 8640000000000000)) return false;
  const { kind, team, player, boss, depth, ed, win, value } = entry;
  if (kind === "rating") return isPlayer(player) && isRating(value);
  if (!inRange(depth, 0, 5) || typeof ed !== "boolean" || (ed && !eligible(boss, depth))) return false;
  if (kind === "mark") {
    return isPlayer(player) && inRange(boss, 0, lastBoss) && inRange(value, 0, ed && depth ? 2 : 1);
  }
  return kind === "run" && typeof win === "boolean" && inRange(boss, !win && depth ? -1 : 0, lastBoss)
    && Array.isArray(team) && inRange(team.length, 1, 3)
    && team.every(m => m && isPlayer(m.player) && inRange(m.pick, 0, nightfarers.length - 1)
      && (m.rating == null || (depth > 0 && isRating(m.rating))))
    && new Set(team.map(m => m.player)).size === team.length;
}

function validJournal(s) {
  const { rotation, events = [] } = s;
  return (!rotation || (Number.isSafeInteger(rotation.week) && Array.isArray(rotation.bosses)
      && rotation.bosses.length <= 3 && rotation.bosses.every(n => inRange(n, 0, everdarkCount - 1))
      && distinct(rotation.bosses)))
    && Array.isArray(events) && events.every(validEntry)
    && new Set(events.map(e => e.id)).size === events.length;
}

// The original clears remain the baseline. Replaying in save order means that
// correcting a run cannot erase an earlier win or a later manual correction.
function progressFor(s) {
  const normal = s.clears.map(row => [...row].map(Number));
  const everdark = bosses.map(() => players.map(() => 0));
  const deep = players.map(() => bosses.map(() => depthNames.map(() => 0)));
  const ratings = players.map(() => ({ current: 0, peak: 0, points: [] }));
  const runs = [];

  function rate(player, rating, time) {
    if (rating == null) return;
    const stats = ratings[player];
    stats.current = rating;
    stats.peak = Math.max(stats.peak, rating);
    stats.points.push({ rating, time });
  }

  function mark({ boss, depth, ed }, player, value, manual) {
    if (depth) {
      const row = deep[player][boss];
      row[depth - 1] = manual ? value : Math.max(row[depth - 1], value);
    }
    // Log an actual Deep Everdark kill on both boards. Manual changes are
    // confined to their own board so cycling a cell has no side effects.
    if (!depth || (ed && !manual)) {
      const table = ed ? everdark : normal;
      table[boss][player] = Number(value > 0);
    }
  }

  for (const entry of s.events || []) {
    if (entry.kind === "mark") {
      mark(entry, entry.player, entry.value, true);
    } else if (entry.kind === "rating") {
      rate(entry.player, entry.value, entry.id);
    } else {
      runs.push(entry);
      for (const member of entry.team) {
        rate(member.player, member.rating, entry.id);
        if (entry.win) mark(entry, member.player, entry.ed && entry.depth ? 2 : 1, false);
      }
    }
  }
  return { normal, everdark, deep, ratings, runs };
}

function updateJournal(s, action) {
  const { entry, previous } = action;
  const events = s.events ??= [];
  if (previous) {
    const i = events.findIndex(e => e.id === previous.id);
    if (i < 0 || JSON.stringify(events[i]) !== JSON.stringify(previous)) {
      throw Error("This entry has changed. Reopen history to see the latest version.");
    }
    if (entry) events[i] = entry;
    else events.splice(i, 1);
  } else {
    if (!validEntry(entry)) throw Error("Check the boss, depth, players and Nightfarers.");
    // Two players can submit different edits in the same millisecond.
    // Resolve collisions against the latest revision, including on retry.
    const ids = new Set(events.map(e => e.id));
    let id = entry.id;
    while (ids.has(id)) id++;
    events.push({ ...entry, id });
  }
  if (!validJournal(s)) throw Error("Check your expedition details.");
  if (JSON.stringify(s).length > 262000) {
    throw Error("The shared history is full. Back it up before removing older records.");
  }
}

function summarize(runs, player = -1) {
  const tally = name => ({ name, wins: 0, count: 0 });
  const characters = nightfarers.map(tally);
  const enemies = new Map();
  const teams = new Map();
  let wins = 0, streak = 0, longest = 0;
  function record(item, win) {
    item.count++;
    item.wins += Number(win);
  }
  for (const run of runs) {
    if (run.win) wins++;
    streak = run.win ? streak + 1 : 0;
    longest = Math.max(longest, streak);
    for (const m of run.team) {
      if (player < 0 || player === m.player) record(characters[m.pick], run.win);
    }
    if (run.boss >= 0) {
      const enemy = (run.ed ? "Everdark " : "") + bosses[run.boss][0];
      if (!enemies.has(enemy)) enemies.set(enemy, tally(enemy));
      record(enemies.get(enemy), run.win);
    }
    if (run.team.length > 1) {
      const team = run.team.map(m => m.player).sort((a, b) => a - b).map(p => players[p]).join(" + ");
      if (!teams.has(team)) teams.set(team, tally(team));
      record(teams.get(team), run.win);
    }
  }
  const ratio = item => item.wins / item.count;
  return {
    wins, longest, count: runs.length,
    characters: characters.sort((a, b) => b.count - a.count),
    enemies: [...enemies.values()].sort((a, b) => ratio(a) - ratio(b) || b.count - a.count),
    teams: [...teams.values()].sort((a, b) => ratio(b) - ratio(a) || b.count - a.count),
  };
}
