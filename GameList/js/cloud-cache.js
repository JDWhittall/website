// Separate from local preview. Only cache public records from successful reads
// and writes, never credentials or an uncommitted draft.
function cached(key) {
  try {
    const rows = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(rows) && rows.every(row => typeof row?.id === "string" &&
        typeof row.name === "string" && Number.isSafeInteger(row.version) && row.version >= 1)) return rows;
  } catch { /* Storage may be disabled. */ }
  return null;
}

export function remember(key, rows) {
  try { localStorage.setItem(key, JSON.stringify(rows)); } catch { /* Caching is optional. */ }
}

const total = rows => rows.reduce((sum, row) => sum + row.version, 0);

export function rememberSave(key, item) {
  const rows = cached(key);
  if (!rows) return;
  const index = rows.findIndex(row => row.id === item.id);
  if (index < 0) rows.push(item);
  else if (rows[index].version < item.version) rows[index] = item;
  remember(key, rows);
}

export async function loadCollection(key, source) {
  const rows = cached(key);
  if (rows?.length) {
    // Rules require every create to start at 1, every update to increment by
    // one, and forbid deletes. An unchanged sum therefore means no writes.
    const { size, versions } = await source.summary();
    const added = size - rows.length;
    const changes = versions - total(rows);
    if (!added && !changes) return rows;

    // For a pure addition, try the newest games. For edits, only records
    // above version 1 can have changed. Always verify the resulting snapshot
    // in case of clock skew, tied timestamps or writes between requests.
    let updates;
    if (added > 0 && changes === added && source.newest) updates = await source.newest(added);
    else if (!added && changes > 0) updates = await source.edited();
    if (updates) {
      const byId = new Map(rows.map(row => [row.id, row]));
      for (const row of updates) byId.set(row.id, row);
      const merged = [...byId.values()];
      if (merged.length === size && total(merged) === versions) {
        remember(key, merged);
        return merged;
      }
    }
  }

  const fresh = await source.all();
  remember(key, fresh);
  return fresh;
}
