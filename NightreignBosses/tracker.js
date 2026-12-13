"use strict";

const players = ["Josh", "Matt", "Tyler", "Kathryn", "David", "Sam"];
const bosses = [
  ["Tricephalos", "Holy"],
  ["Gaping Jaw", "Poison"],
  ["Sentient Pest", "Fire"],
  ["Augur", "Lightning"],
  ["Equilibrious Beast", "Madness"],
  ["Darkdrift Knight", "Lightning"],
  ["Fissure in the Fog", "Fire"],
  ["Balancers", "Sleep", true],
  ["Night Aspect", "Holy"],
  ["Dreglord", "Fire / Holy", true],
];
const nightfarers = [
  "Wylder", "Guardian", "Ironeye", "Duchess", "Raider",
  "Revenant", "Recluse", "Executor", "Scholar", "Undertaker",
];
const OUT = -2;
const READY = -1;

// Each row follows columns C through H. COUNTIF("<>") includes "Gamer" and "-".
function initialState() {
  return {
    clears: [
      "111111", "111111", "111111", "111111", "111111",
      "111011", "111110", "101000", "111010", "000000",
    ],
    picks: [OUT, OUT, OUT, 5, 7, OUT],
    locks: players.map(() => false),
    unique: true,
    roll: 0,
  };
}

function validState(s) {
  const validList = (list, length, test) =>
    Array.isArray(list) && list.length === length && list.every(test);
  return s && validList(s.clears, bosses.length, row => typeof row === "string" && /^[01]{6}$/.test(row))
    && validList(s.picks, players.length, n => Number.isInteger(n) && n >= OUT && n < nightfarers.length)
    && validList(s.locks, players.length, (lock, i) => typeof lock === "boolean" && (!lock || s.picks[i] >= 0))
    && typeof s.unique === "boolean" && (!s.unique || distinct(s.picks))
    && Number.isSafeInteger(s.roll) && s.roll >= 0;
}

function distinct(picks) {
  const assigned = picks.filter(n => n >= 0);
  return new Set(assigned).size === assigned.length;
}

function canRoll(s) {
  return s.picks.some((pick, i) => pick !== OUT && !s.locks[i]);
}

function rollParty(s) {
  if (!canRoll(s)) throw Error("Select at least one unlocked player to roll.");
  const pool = nightfarers.map((_, i) => i).filter(n =>
    !s.unique || !s.picks.some((pick, i) => s.locks[i] && pick === n));
  s.picks = s.picks.map((pick, i) => {
    if (pick === OUT || s.locks[i]) return pick;
    const index = Math.floor(Math.random() * pool.length);
    return s.unique ? pool.splice(index, 1)[0] : pool[index];
  });
  s.roll++;
}

// Replay an intended edit against the newest revision if another player just saved.
function edit(state, { type, player, boss, value }) {
  const s = structuredClone(state);
  switch (type) {
    case "clear": {
      const row = [...s.clears[boss]];
      row[player] = value ? "1" : "0";
      s.clears[boss] = row.join("");
      break;
    }
    case "playing":
      if (!value) {
        s.picks[player] = OUT;
        s.locks[player] = false;
      } else if (s.picks[player] === OUT) s.picks[player] = READY;
      break;
    case "pick":
      if (s.locks[player] || s.picks[player] === OUT) throw Error("That player is locked or sitting out.");
      s.picks[player] = value;
      break;
    case "lock":
      if (s.picks[player] < 0) throw Error("Pick a Nightfarer before locking.");
      s.locks[player] = value;
      break;
    case "unique":
      s.unique = value;
      if (value) {
        const reserved = new Set(s.picks.filter((_, i) => s.locks[i]));
        if (reserved.size !== s.locks.filter(Boolean).length) {
          throw Error("Unlock duplicate picks before forcing unique Nightfarers.");
        }
        s.picks = s.picks.map((pick, i) => {
          if (pick < 0 || s.locks[i]) return pick;
          if (reserved.has(pick)) return READY;
          reserved.add(pick);
          return pick;
        });
      }
      break;
    case "roll":
      rollParty(s);
      break;
    default:
      throw Error("Unknown edit.");
  }
  if (!validState(s)) throw Error("That Nightfarer is already taken.");
  return s;
}
