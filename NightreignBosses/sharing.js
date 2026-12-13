"use strict";

const hostPattern = /^[a-z0-9-]+(?:\.firebaseio\.com|\.[a-z0-9-]+\.firebasedatabase\.app)$/;
const localKey = "nightreign:local:v1";
const lastKey = "nightreign:party:v1";
const $ = selector => document.querySelector(selector);

function remember(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function recall(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function localState() {
  const state = JSON.parse(recall(localKey));
  if (state === null) return initialState();
  if (!validState(state)) throw Error("Cannot read this browser’s save.");
  return state;
}

function partyURL(hash) {
  const match = /^#party=([^/]+)\/([0-9a-f]{48})$/.exec(hash);
  if (match && hostPattern.test(match[1])) return `https://${match[1]}/party/${match[2]}.json`;
  return null;
}

// A dedicated database grants access to just this random path. Require one
// revision per write so simultaneous saves cannot silently replace each other.
function rules(token) {
  return JSON.stringify({
    rules: {
      party: {
        [token]: {
          ".read": true,
          ".write": "newData.hasChildren(['revision', 'tracker']) && ((!data.exists() && newData.child('revision').val() === 1) || (data.exists() && newData.child('revision').val() === data.child('revision').val() + 1))",
          revision: { ".validate": "newData.isNumber()" },
          tracker: { ".validate": "newData.isString() && newData.val().length <= 1024" },
          "$other": { ".validate": false },
        },
      },
    },
  }, null, 2);
}

async function put(url, revision, state) {
  return fetch(url, {
    method: "PUT",
    body: JSON.stringify({ revision, tracker: JSON.stringify(state) }),
    signal: AbortSignal.timeout(10000),
  });
}

function liveParty(url, update, connection) {
  let current;
  let revision = 0;
  let stream;
  let retry;

  function accept(record) {
    if (!Number.isSafeInteger(record?.revision) || record.revision < 1) throw Error("Party unavailable.");
    if (record.revision <= revision) return;
    const state = JSON.parse(record.tracker);
    if (!validState(state)) throw Error("Invalid party data.");
    current = state;
    revision = record.revision;
    update(state);
  }

  async function refresh() {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error("Check the party link and database rules.");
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
    stream = new EventSource(url);
    stream.addEventListener("put", async event => {
      try {
        const { path, data } = JSON.parse(event.data);
        if (path === "/") accept(data);
        else await refresh();
        connection(true);
        remember(lastKey, location.hash);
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
        response = await put(url, base + 1, next);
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

function setupSharing(getState, shared) {
  const dialog = $("#sharing");
  const message = $("#message");
  const base = location.href.split("#")[0];
  $("#local-info").hidden = shared;
  $("#shared-info").hidden = !shared;
  $("#leave").href = base;
  $("#invite").value = location.href;
  if (location.protocol === "file:") {
    $("#local-info p").textContent += " Host this page before creating your party so your friends can open the link.";
    $("#invite").value = location.hash;
    $("#shared-info p").textContent = "You're viewing a local file. Append this party code, including the #, to the hosted tracker URL to share it.";
  }
  const last = recall(lastKey);
  if (partyURL(last)) {
    $("#previous").hidden = false;
    $("#previous").href = base + last;
  }
  $("#share").onclick = () => {
    message.textContent = "";
    dialog.showModal();
  };
  if (shared && history.state?.createdParty) {
    history.replaceState(null, "");
    dialog.showModal();
  }

  async function copy(field, feedback) {
    try {
      await navigator.clipboard.writeText(field.value);
      message.textContent = feedback;
    } catch {
      field.closest("details")?.setAttribute("open", "");
      field.select();
      message.textContent = "Copy the selected text manually.";
    }
  }
  $("#copy-link").onclick = () => copy($("#invite"), "Party link copied.");
  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)),
    byte => byte.toString(16).padStart(2, "0")).join("");
  $("#rules").value = rules(token);
  $("#copy-rules").onclick = () => copy($("#rules"), "Rules copied. Publish them in Firebase.");
  $("#connect").onsubmit = async event => {
    event.preventDefault();
    const db = new URL($("#url").value);
    const hash = "#party=" + db.hostname + "/" + token;
    const url = partyURL(hash);
    if (!url || db.protocol !== "https:" || db.pathname !== "/" || db.port || db.search || db.hash || db.username || db.password) {
      message.textContent = "Enter the HTTPS root URL from your Realtime Database.";
      return;
    }
    const submit = $("#connect button[type=submit]");
    submit.disabled = true;
    message.textContent = "Creating party…";
    try {
      const response = await put(url, 1, getState());
      if (!response.ok) throw Error();
      history.pushState({ createdParty: true }, "", hash);
      location.reload();
    } catch {
      message.textContent = "Couldn’t create the party. Check the database URL and publish the rules from this window.";
      submit.disabled = false;
    }
  };
}
