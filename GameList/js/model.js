export const key = value => value.trim().toLowerCase().normalize("NFKC");
export const genres = game => game.genre.split(",").map(s => s.trim()).filter(Boolean);

export function range(value) {
  const match = /^(\d{1,4})(?:\s*[-–—]\s*(\d{1,4}))?$/.exec(value);
  if (!match) return null;
  const min = Number(match[1]);
  const max = Number(match[2] ?? min);
  return min && min <= max ? { min, max } : null;
}

export function safeUrl(value, image = false) {
  if (!value) return "";
  if (image && /^images\/(covers|avatars)\/[\w-]+\.(webp|jpg)$/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

function supports(bounds, count) {
  return bounds && count >= bounds.min && count <= bounds.max;
}

// Keep a real expansion's range. Combining the extremes of different boxes
// could advertise a player count that no single expansion supports.
export function expandedPlayers(game, expansions, filters = {}) {
  const base = range(game.players);
  const { players, owner, time } = filters;
  let best = null;
  for (const expansion of expansions) {
    if (owner && !expansion.ownerIds.includes(owner)) continue;
    if (time && !(range(expansion.playtime)?.max <= Number(time))) continue;
    const bounds = range(expansion.players);
    if (!bounds || (players && !supports(bounds, players))) continue;
    if (base && bounds.max <= base.max && (!players || supports(base, players))) continue;
    if (!best || bounds.max > best.max || (bounds.max === best.max && bounds.min < best.min)) best = bounds;
  }
  return best;
}

export function matches(game, filters, profiles, parent, expanded = null) {
  const { search, owner, players, time, genre } = filters;
  if (owner && !game.ownerIds.includes(owner)) return false;
  if (genre && !genres(game).includes(genre)) return false;
  if (time && !(range(game.playtime)?.max <= Number(time))) return false;
  if (players && !supports(range(game.players), players) && !supports(expanded, players)) return false;
  const text = [game.name, game.description, game.genre, game.notes, parent?.name,
    ...profiles.filter(p => game.ownerIds.includes(p.id)).map(p => p.name)].join(" ");
  return key(text).includes(key(search));
}

export function sortGames(games, sort) {
  const name = (a, b) => a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" });
  const time = game => range(game.playtime)?.max ?? Infinity;
  const compare = {
    az: name, za: (a, b) => name(b, a),
    time: (a, b) => time(a) - time(b) || name(a, b),
    recent: (a, b) => b.createdAt - a.createdAt,
    shelf: (a, b) => a.createdAt - b.createdAt
  };
  return games.sort(compare[sort]);
}

// Owner checkboxes follow the current profile order, which can change on rename.
export function unchanged(record, fields) {
  return !!record && Object.entries(fields).every(([name, value]) => {
    if (name !== "ownerIds") return record[name] === value;
    return record.ownerIds.length === value.length && value.every(id => record.ownerIds.includes(id));
  });
}

export function checkVersion(current, incoming) {
  if ((current?.version ?? 0) !== incoming.version - 1) {
    throw new Error("Someone else changed this record. Reload the page before editing again.");
  }
}
