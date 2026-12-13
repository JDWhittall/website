"use strict";

const paths = {
  swords: '<path d="m3 3 4 1 12 13-2 2L4 7zM14 19l5-5m-1 4 4 4m-19 0 4-4m-3-4 6 6m-4-3 4-4m4-4 4-5 4-1-1 4-5 5"/>',
  dice: '<path d="m12 1 10 6v10l-10 6-10-6V7zM2 7l10 5 10-5M12 12v11"/><path stroke-width="2.4" d="M12 6.5h.01M6 12h.01M9 16.5h.01M16 16h.01M19 11.5h.01"/>',
  group: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1m0-15a3.5 3.5 0 0 1 0 6.5m2 3q4 1 4 5"/>',
  eyeOff: '<path d="m3 3 18 18M9 5.5Q16 3 23 12q-1 2-4 4M5 7q-2 2-4 5 6 9 15 6m-7-9a4 4 0 0 0 6 6"/>',
  eye: '<path d="M1 12Q12-3 23 12 12 27 1 12Z"/><circle cx="12" cy="12" r="3.5"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4 2.8q-1 .5-1 2m0 3h.01"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  unlock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8-1m-4 9v2"/>',
  shuffle: '<path d="M3 6h2c6 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 5-4M14 10q2-4 4-4h3m-3-3 3 3-3 3"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16H3V3h13v1"/>',
  check: '<path stroke-width="2.7" d="m5 12 4.5 5L20 6.5"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6 6 12 12m-12 0L18 6"/>',
  Holy: '<path fill="currentColor" stroke="none" d="m12 0 2.1 8 5-4-3 6 8 2-8 2 3 6-5-4-2.1 8-2-8-5 4 3-6-8-2 8-2-3-6 5 4z"/>',
  Poison: '<path d="M12 2C11 7 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z" fill="currentColor" fill-opacity=".4"/><path d="M8 15q0 3 3 4"/>',
  Fire: '<path stroke="none" fill="currentColor" d="M11 1c3 6-5 8-3 13-2-1-2-3-2-4-6 9 1 12 5 13-4-5 1-6 2-11 1 4 5 6 1 11 7-2 9-9 3-15 1 3 0 4-1 5 1-5-2-10-5-12"/>',
  Lightning: '<path fill="currentColor" d="m15 1-11 13h7L9 23 20 9h-7z"/>',
  Madness: '<path d="M1 12q11-15 22 0-11 15-22 0Z"/><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="m12 2 0 2m-7 0 1 2m13-2-1 2"/>',
  Sleep: '<path fill="currentColor" d="M13 2a10 10 0 1 0 9 14A10 10 0 0 1 13 2Z"/><path d="M18 4v6m-3-3h6"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

document.querySelectorAll("[data-icon]").forEach(el => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
document.querySelectorAll(".close").forEach(el => el.onclick = () => el.closest("dialog").close());
$("#help").onclick = () => $("#instructions").showModal();
document.querySelectorAll("nav button").forEach(button => {
  button.onclick = () => document.getElementById(button.dataset.target).scrollIntoView();
});

const party = partyURL(location.hash);
let state = initialState();
let revealed = false;
let connected = !party;
let busy = false;
let saveShared;
let temporary = false;
let toastTimer;

function toast(text) {
  clearTimeout(toastTimer);
  $("#toast").textContent = text;
  toastTimer = setTimeout(() => $("#toast").textContent = "", 4500);
}

function status(text, live = false) {
  $("#status").textContent = text;
  $("#status").classList.toggle("live", live);
}

async function change(action) {
  if (!connected || busy) return;
  busy = true;
  try {
    if (party) {
      document.querySelector("main").inert = true;
      await saveShared(action);
    } else {
      const next = edit(temporary ? state : localState(), action);
      if (!remember(localKey, JSON.stringify(next))) {
        temporary = true;
        status("Unsaved");
        toast("Browser storage unavailable. Changes last until you reload.");
      } else if (temporary) {
        temporary = false;
        status("Local save");
      }
      display(next);
    }
  } catch (e) {
    toast(e.message);
    display(state);
  } finally {
    busy = false;
    document.querySelector("main").inert = !connected;
  }
}

function makeTable() {
  const shown = revealed ? bosses : bosses.slice(0, -1);
  $("#spoilers").innerHTML = icon(revealed ? "eye" : "eyeOff") + (revealed ? "Spoilers on" : "Spoilers off");
  $("#spoilers").setAttribute("aria-pressed", revealed);
  $("#spoilers").title = revealed ? "Hide spoilers" : "Reveal hidden bosses for this visit";
  $("#headers").innerHTML = '<th>Nightlord</th><th>Weakness</th>' +
    players.map(name => `<th scope="col"><span>${name}</span></th>`).join("") + '<th>Total</th>';
  $("#bosses").innerHTML = shown.map(([name, weakness, dlc], i) => {
    const element = weakness.split(" ")[0];
    const image = i === 9 ? '<img src="assets/sigil.svg" alt="">' : "";
    return `<tr>
      <th scope="row"><div class="boss">
        <span class="portrait" style="background-position:${i % 3 * 50}% ${Math.floor(i / 3) * 50}%">${image}</span>
        <span>${name}${dlc ? '<small>DLC</small>' : ""}
          <span class="compact"><span class="weak ${element}">${icon(element)}${weakness}</span><span class="score"></span></span>
        </span>
      </div></th>
      <td><span class="weak ${element}">${icon(element)}${weakness}</span></td>
      ${players.map((player, j) => `<td><button class="clear" data-player="${j}" data-boss="${i}"
        aria-label="${player} cleared ${name}"><span>${icon("check")}</span></button></td>`).join("")}
      <td></td></tr>`;
  }).join("");
  $("#totals").innerHTML = '<th scope="row">Total clears</th><td></td>' + "<td></td>".repeat(players.length + 1);
}

function count(done, total) {
  return `<span class="count ${done === total ? "complete" : ""}"><b>${done}</b><span>/</span>${total}</span>`;
}

function updateTable() {
  const rows = Array.from($("#bosses").rows);
  const scores = players.map(() => 0);
  let all = 0;
  rows.forEach((row, i) => {
    let done = 0;
    row.querySelectorAll(".clear").forEach((button, j) => {
      const checked = state.clears[i][j] === "1";
      button.setAttribute("aria-pressed", checked);
      if (checked) { done++; scores[j]++; }
    });
    all += done;
    row.lastElementChild.innerHTML = count(done, players.length);
    row.querySelector(".score").textContent = done + "/" + players.length;
  });
  const total = rows.length * players.length;
  scores.forEach((n, i) => $("#totals").cells[i + 2].innerHTML = count(n, rows.length));
  $("#totals").lastElementChild.textContent = Math.round(all / total * 100) + "%";
  $("#overall").innerHTML = count(all, total);
  $("#fill").style.width = all / total * 100 + "%";
}

$("#bosses").onclick = event => {
  const button = event.target.closest(".clear");
  if (!button) return;
  const { player, boss } = button.dataset;
  change({ type: "clear", player: +player, boss: +boss, value: button.getAttribute("aria-pressed") !== "true" });
};
$("#spoilers").onclick = () => {
  revealed = !revealed;
  makeTable();
  updateTable();
};

const roster = players.map((name, player) => {
  const row = document.createElement("div");
  row.className = "roster-grid member";
  row.innerHTML = `<label><input type="checkbox"><span>${icon("check")}</span>${name}</label>
    <div class="choice">
      <div class="face"></div><span class="pick"></span>${icon("down")}
      <select aria-label="${name}’s Nightfarer"><option value="-1" disabled>Roll or pick</option>
        ${nightfarers.map((n, i) => `<option value="${i}">${n}</option>`).join("")}
      </select>
    </div>
    <button class="quiet lock" aria-label="Lock ${name}’s Nightfarer"></button>`;
  $("#roster").append(row);
  const playing = row.querySelector("input");
  const lock = row.querySelector("button");
  const select = row.querySelector("select");
  playing.onchange = () => change({ type: "playing", player, value: playing.checked });
  lock.onclick = () => change({ type: "lock", player, value: !state.locks[player] });
  select.onchange = () => change({ type: "pick", player, value: Number(select.value) });
  return { row, playing, lock, select };
});

function updateShuffle(rolled) {
  const results = [];
  roster.forEach(({ row, playing, lock, select }, i) => {
    const pick = state.picks[i];
    const active = pick !== OUT;
    const locked = state.locks[i];
    row.classList.toggle("active", active);
    playing.checked = active;
    select.disabled = !active || locked;
    select.value = Math.max(READY, pick);
    nightfarers.forEach((_, n) => {
      select.options[n + 1].disabled = state.unique && state.picks.some((p, j) => i !== j && p === n);
    });
    const face = row.querySelector(".face");
    face.hidden = pick < 0;
    face.style.backgroundPosition = `${pick % 5 * 25}% ${Math.floor(pick / 5) * 100}%`;
    row.querySelector(".pick").textContent = active ? nightfarers[pick] || "Roll or pick" : "—";
    lock.innerHTML = icon(locked ? "lock" : "unlock");
    lock.disabled = pick < 0;
    lock.setAttribute("aria-pressed", locked);
    lock.title = locked ? "Unlock pick" : "Lock pick";
    if (rolled && active) {
      results.push(players[i] + " drew " + nightfarers[pick]);
      if (!locked && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        row.querySelector(".choice").animate([
          { opacity: 0.2, transform: "translateY(-6px)" },
          { opacity: 1, transform: "translateY(0)", filter: "brightness(1.9)", offset: 0.55 },
          { filter: "brightness(1)" },
        ], { duration: 650, delay: 55 * i, fill: "backwards" });
      }
    }
  });
  if (rolled) $("#last-roll").textContent = results.join(". ");
  $("#unique").checked = state.unique;
  $("#roll").disabled = !canRoll(state);
  $("#roll").title = canRoll(state) ? "" : "Select at least one unlocked player";
}

function display(next, notify = true) {
  const rolled = notify && next.roll > state.roll;
  state = next;
  updateTable();
  updateShuffle(rolled);
  if (rolled && $("#roster").getBoundingClientRect().bottom > innerHeight) {
    toast($("#last-roll").textContent);
  }
}

$("#unique").onchange = event => change({ type: "unique", value: event.target.checked });
$("#roll").onclick = () => change({ type: "roll" });
window.addEventListener("hashchange", () => {
  if (partyURL(location.hash) !== party || location.hash.startsWith("#party=")) location.reload();
});

makeTable();
display(state);
setupSharing(() => state, Boolean(party));
if (party) {
  status("Connecting…");
  $("main").inert = true;
  let loaded = false;
  saveShared = liveParty(party, next => {
    display(next, loaded);
    loaded = true;
  }, online => {
    connected = online;
    $("main").inert = busy || !connected;
    status(online ? "Live sync" : "Reconnecting…", online);
    if (!online && !loaded) toast("Can’t reach this party. Check your link and database rules.");
  });
} else {
  if (location.hash.startsWith("#party=")) toast("Invalid party link. Showing your local save.");
  try { display(localState(), false); } catch (e) { toast(e.message); }
  window.addEventListener("storage", event => {
    if (event.key === localKey) display(localState());
  });
}
