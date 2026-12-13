"use strict";

// This tracker is intentionally public. Everyone uses the same Firebase record.
// Access to the rest of the database stays restricted by the existing rules.
const trackerURL = "https://nightreign-bosses-default-rtdb.europe-west1.firebasedatabase.app/party/d0d6174e5eb025d79569a53488c302555f9f7b6e9a910f58.json";

async function put(revision, state) {
  return fetch(trackerURL, {
    method: "PUT",
    body: JSON.stringify({ revision, tracker: JSON.stringify(state) }),
    signal: AbortSignal.timeout(10000),
  });
}

function liveTracker(update, connection) {
  let current;
  let revision = 0;
  let stream;
  let retry;

  function accept(record) {
    if (!Number.isSafeInteger(record?.revision) || record.revision < 1) throw Error("Tracker unavailable.");
    if (record.revision <= revision) return;
    const state = JSON.parse(record.tracker);
    if (!validState(state)) throw Error("Invalid tracker data.");
    current = state;
    revision = record.revision;
    update(state);
  }

  async function refresh() {
    const response = await fetch(trackerURL, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error("Couldn’t refresh the shared tracker.");
    accept(await response.json());
  }

  function reconnect() {
    stream?.close();
    connection(false);
    clearTimeout(retry);
    if (navigator.onLine) retry = setTimeout(listen, 4000);
  }

  function listen() {
    clearTimeout(retry);
    stream?.close();
    if (!navigator.onLine) return reconnect();
    stream = new EventSource(trackerURL);
    stream.addEventListener("put", async event => {
      try {
        const { path, data } = JSON.parse(event.data);
        if (path === "/") accept(data);
        else await refresh();
        connection(true);
      } catch { reconnect(); }
    });
    for (const type of ["error", "cancel", "auth_revoked", "patch"]) {
      stream.addEventListener(type, reconnect);
    }
  }

  window.addEventListener("offline", reconnect);
  window.addEventListener("online", listen);
  listen();
  return async action => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const base = revision;
      const next = edit(current, action);
      let response;
      try {
        response = await put(base + 1, next);
      } catch {
        reconnect();
        throw Error("Save unconfirmed. Check the tracker after reconnecting.");
      }
      if (response.ok) {
        accept(await response.json());
        return;
      }
      // A stale revision is rejected by Firebase rules. Retry only when
      // another write actually won, never replay a timed-out roll.
      await refresh();
      if (revision === base) break;
    }
    throw Error("Couldn’t save. Check your connection and database rules.");
  };
}
