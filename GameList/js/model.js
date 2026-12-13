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

export function matches(game, filters, profiles, parent) {
  const { search, owner, players, time, genre } = filters;
  if (owner && !game.ownerIds.includes(owner)) return false;
  if (genre && !genres(game).includes(genre)) return false;
  if (time && !(range(game.playtime)?.max <= Number(time))) return false;
  if (players) {
    const bounds = range(game.players);
    if (!bounds || players < bounds.min || players > bounds.max) return false;
  }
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

export function checkVersion(current, incoming) {
  if ((current?.version ?? 0) !== incoming.version - 1) {
    throw new Error("Someone else changed this record. Reload the page before editing again.");
  }
}
