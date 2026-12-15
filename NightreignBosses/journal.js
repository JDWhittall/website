"use strict";

const editor = $("#editor");
const form = $("#record-form");
const book = $("#book");
const dateLabel = time => new Date(time).toLocaleString("en-GB", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const options = (names, selectedIndex) => names.map((name, i) =>
  `<option value="${i}" ${selectedIndex === i ? "selected" : ""}>${name}</option>`).join("");
const ratingInput = (value = "", hint = "—") =>
  `<input type="number" inputmode="numeric" min="0" max="${maxRating}" value="${value}" placeholder="${hint}">`;

function editDialog(title, fields, submitLabel, actionFor) {
  $("#edit-title").textContent = title;
  $("#fields").innerHTML = fields;
  const submit = $("#record-form [type=submit]");
  const issue = $("#editor .problem");
  issue.textContent = "";
  submit.textContent = submitLabel;
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    issue.textContent = "";
    submit.disabled = true;
    try {
      const action = actionFor();
      if (await change(action)) {
        editor.close();
        if (!book.open) toast("Saved to the shared tracker.");
      }
    } catch (e) {
      issue.textContent = e.message;
    } finally {
      submit.disabled = false;
    }
  };
  editor.showModal();
  editor.scrollTop = 0;
}

$("#set-week").onclick = () => {
  const week = rotationWeek();
  const end = new Date((week + 1) * 604800000 + 3600000);
  editDialog("Weekly rotation", `<p>Select up to three Sovereigns you see in the game. These highlights expire on ${end.toLocaleString("en-GB", {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"})}.</p>
    <div class="weekly-grid">${bosses.slice(0, everdarkCount).map(([name], i) =>
      `<label><input type="checkbox" value="${i}" ${rotation().includes(i) ? "checked" : ""}>${portrait(i, true)}${name}</label>`).join("")}</div>`,
    "Save rotation", () => {
      if (week !== rotationWeek()) throw Error("A new week has started. Reopen the rotation.");
      return { type: "rotation", value: { week, bosses: [...form.querySelectorAll(":checked")].map(el => +el.value) } };
    });
};

function updateRating(previous) {
  const player = previous?.player ?? selected;
  const current = previous?.value ?? progress.ratings[player].current;
  editDialog(players[player] + "’s rating",
    `<p>Enter the rating shown in Deep of Night. This updates your depth and rating chart without recording a run.</p>
     <label>Rating${ratingInput(current)}</label><p id="rating-preview"></p>`,
    "Save rating", () => ({
      type: "journal", previous,
      entry: { kind: "rating", id: previous?.id ?? Date.now(), player, value: input.valueAsNumber },
    }));
  const input = $("#fields input");
  input.required = true;
  input.oninput = () => {
    $("#rating-preview").textContent = isRating(input.valueAsNumber) ? "Depth " + depthName(input.valueAsNumber) : "";
  };
  input.oninput();
  input.select();
}
$("#rate").onclick = () => updateRating();

function editRun(previous) {
  const startMode = previous ? modeOf(previous) : mode;
  const startDepth = previous?.depth || depthOf(progress.ratings[selected].current);
  const team = previous?.team ?? state.picks.flatMap((pick, player) => pick === OUT ? [] : [{ player, pick }]);
  editDialog(previous ? "Edit expedition" : "Log expedition", `
    <div class="form-pair">
      <label>Mode<select id="run-mode">${Object.entries(modeLabels).map(([key, name]) =>
        `<option value="${key}" ${startMode === key ? "selected" : ""}>${name}</option>`).join("")}</select></label>
      <label>Result<select id="result"><option value="win">Victory</option>
        <option value="loss" ${previous?.win === false ? "selected" : ""}>Defeat</option></select></label>
    </div>
    <div class="form-pair">
      <label>Nightlord<select id="lord" required></select></label>
      <label class="deep-field">Depth<select id="level">${depthNames.map((label, i) =>
        `<option value="${i+1}" ${i+1 === startDepth ? "selected" : ""}>Depth ${label}</option>`).join("")}</select></label>
    </div>
    <label id="variant"><input type="checkbox" ${previous?.ed ? "checked" : ""}> Everdark Sovereign</label>
    <div class="participant-row caption"><span>Players</span><span>Nightfarer</span><span class="deep-field">New rating</span></div>
    ${players.map((name, i) => {
      const item = team.find(m => m.player === i);
      return `<div class="participant-row participant">
        <label><input type="checkbox" ${item ? "checked" : ""}>${name}</label>
        <select required aria-label="${name}’s Nightfarer">
          <option value="">Select…</option>${options(nightfarers, item?.pick ?? state.picks[i])}
        </select>
        <label class="deep-field"><span class="sr-only">${name}’s rating</span>${ratingInput(item?.rating ?? "")}</label>
      </div>`;
    }).join("")}
    <p class="form-note">Choose up to three players. <span class="deep-field">Leave a rating blank to keep the previous value.</span></p>
    `, previous ? "Save changes" : "Save expedition", () => {
      const team = [];
      rows.forEach((row, player) => {
        if (!row.querySelector("[type=checkbox]").checked) return;
        const member = { player, pick: +row.querySelector("select").value };
        const input = row.querySelector("[type=number]");
        if (!input.disabled && input.value !== "") member.rating = input.valueAsNumber;
        team.push(member);
      });
      if (!team.length || team.length > 3) throw Error("Select between one and three players.");
      const depth = type.value === "deep" ? +$("#level").value : 0;
      const ed = type.value === "everdark" || (!$("#variant").hidden && $("#variant input").checked);
      const entry = { kind: "run", id: previous?.id ?? Date.now(), depth, ed, win: $("#result").value === "win",
        boss: +lord.value, team };
      return { type: "journal", entry, previous };
    });

  const rows = [...form.querySelectorAll(".participant")];
  const type = $("#run-mode"), lord = $("#lord");
  function controls() {
    const deep = type.value === "deep";
    form.classList.toggle("deep-run", deep);
    for (const el of form.querySelectorAll(".deep-field")) el.hidden = !deep;
    $("#variant").hidden = !deep || !lord.value || !eligible(+lord.value, +$("#level").value);
    rows.forEach(row => {
      const off = !row.querySelector("[type=checkbox]").checked;
      row.querySelector("select").disabled = off;
      row.querySelector("[type=number]").disabled = off || !deep;
    });
  }
  function bossChoices() {
    const current = lord.value;
    // Keep an existing result editable even when Normal's extra row is hidden.
    const choices = bossesForMode(type.value, revealed || previous?.boss === lastBoss);
    lord.innerHTML = '<option value="">Select a boss…</option>' +
      choices.map(([name], i) => `<option value="${i}">${name}</option>`).join("") +
      (type.value === "deep" && $("#result").value === "loss" ? '<option value="-1">Unknown boss</option>' : "");
    lord.value = current;
    if (lord.selectedIndex < 0) lord.selectedIndex = 0;
    controls();
  }
  type.onchange = $("#result").onchange = bossChoices;
  $("#level").onchange = lord.onchange = controls;
  rows.forEach(row => row.querySelector("input").onchange = controls);
  bossChoices();
  if (previous) lord.value = String(previous.boss);
  controls();
}
$("#log").onclick = () => editRun();

let view = "history";
let limit = 15;
let chartPlayer = 0;
$("#filter-player").innerHTML = '<option value="-1">All players</option>' + options(players, -1);

function openBook(page) {
  view = page;
  limit = 15;
  if (!book.open) {
    chartPlayer = selected;
    $("#filter-player").value = "-1";
    $("#filter-mode").value = "";
  }
  renderBook();
  if (!book.open) book.showModal();
  book.scrollTop = 0;
}
$("#history").onclick = () => openBook("history");
$("#stats").onclick = () => openBook("stats");
$("#switch-book").onclick = () => openBook(view === "stats" ? "history" : "stats");
$("#filter-mode").onchange = $("#filter-player").onchange = () => {
  limit = 15;
  renderBook();
};

function renderBook() {
  const history = view === "history";
  $("#book-title").textContent = history ? "Expedition history" : "Statistics";
  $("#switch-book").innerHTML = history ? icon("chart") + "Stats" : icon("history") + "History";
  const player = +$("#filter-player").value;
  const filter = $("#filter-mode").value;
  const entries = (state.events || []).filter(e => {
    if (e.kind === "rating") return (!filter || filter === "deep") && (player === -1 || player === e.player);
    return e.kind === "run" && (!filter || modeOf(e) === filter)
      && (player === -1 || e.team.some(m => m.player === player));
  });
  $("#book-content").innerHTML = history ? renderHistory(entries.reverse())
    : renderStats(entries.filter(e => e.kind === "run"), player, filter);
}

function renderHistory(entries) {
  if (!entries.length) return '<p class="empty">No entries yet. Use Log expedition to add a result or adjust your filters.</p>';
  return entries.slice(0, limit).map(entry => {
    const { id, boss, depth, ed, team, win } = entry;
    const rating = entry.kind === "rating";
    const name = rating ? players[entry.player] + " · Rating update" : bosses[boss]?.[0] || "Unknown boss";
    const result = rating ? "Depth " + depthName(entry.value) : win ? "Victory" : "Defeat";
    const detail = rating ? number(entry.value) + " points" :
      modeLabels[modeOf(entry)] + (depth ? " " + depthNames[depth - 1] + (ed ? " · Everdark" : "") : "");
    return `<article class="entry">
      ${boss >= 0 ? portrait(boss, ed) : icon(rating ? "depth" : "help")}
      <div><strong>${name}</strong> <span class="outcome ${!rating && !win ? "lost" : ""}">${result}</span>
        <div class="stamp">${detail} · ${dateLabel(id)}</div>
        ${rating ? "" : `<div class="names">${team.map(m => `<span>${players[m.player]} · ${nightfarers[m.pick]}${m.rating == null ? "" : " (" + number(m.rating) + ")"}</span>`).join("")}</div>`}
      </div>
      <div class="entry-actions">
        <button data-edit="${id}" aria-label="Edit ${name}" title="Edit">${icon("edit")}</button>
        <button data-remove="${id}" aria-label="Remove ${name}" title="Remove">${icon("close")}</button>
      </div>
    </article>`;
  }).join("") + (entries.length > limit ? '<button class="outline" id="more">Show more</button>' : "");
}

$("#book-content").onclick = event => {
  const btn = event.target.closest("button");
  if (!btn) return;
  if (btn.id === "more") {
    limit += 15;
    renderBook();
    return;
  }
  const entry = state.events.find(e => e.id === +(btn.dataset.edit || btn.dataset.remove));
  if (!entry) return;
  if (btn.dataset.edit) {
    if (entry.kind === "rating") updateRating(entry);
    else editRun(entry);
  } else {
    editDialog("Remove entry?", `<p>Remove the ${entry.kind === "rating" ? "rating update" : "expedition"} from ${dateLabel(entry.id)} for everyone? Progress and statistics will be recalculated.</p>`,
      "Remove entry", () => ({ type: "journal", previous: entry }));
  }
};

function renderChart(player) {
  const id = player < 0 ? chartPlayer : player;
  const { points, current, peak } = progress.ratings[id];
  const heading = `<div class="chart-title"><h3>Rating history</h3>
    ${player < 0 ? `<select id="chart-player" aria-label="Rating history for">${options(players, id)}</select>` : players[id]}
    </div>`;
  if (!points.length) return heading + '<p class="empty">Enter a rating on the Deep of Night tab or when logging an expedition.</p>';
  const top = Math.max(1000, Math.ceil(peak / 1000) * 1000);
  const x = i => points.length === 1 ? 340 : 60 + i / (points.length - 1) * 590;
  const y = n => 160 - 140 * n / top;
  const coords = points.map(({ rating }, i) => x(i) + "," + y(rating));
  const ticks = [0, top / 2, top];
  return heading + `<div class="stamp">Current ${number(current)} · Peak ${number(peak)} · ${points.length} recorded</div>
    <svg class="chart" viewBox="0 0 670 182" role="img" aria-label="${players[id]}’s ratings by entry, from ${points[0].rating} to ${current}">
      ${ticks.map(n => `<text x="48" y="${y(n) + 5}" text-anchor="end">${number(n)}</text>
        <path stroke="#455268" stroke-dasharray="4 5" d="M60 ${y(n)}H650"/>`).join("")}
      <polyline points="${coords.join(" ")}" stroke="currentColor" fill="none" stroke-width="3"/>
      ${points.map(({ rating, time }, i) => `<circle data-point="${i}" cx="${x(i)}" cy="${y(rating)}" r="${points.length > 60 ? 2 : 4}">
        <title>${dateLabel(time)} · ${number(rating)}</title></circle>`).join("")}
    </svg>
    ${points.length > 1 ? `<input type="range" id="chart-scrub" aria-label="Rating by entry" min="0" max="${points.length - 1}" value="${points.length - 1}">
      <output id="chart-value" for="chart-scrub">${dateLabel(points.at(-1).time)} · ${number(current)} points</output>` : ""}
    <div class="chart-dates"><span>${dateLabel(points[0].time)}</span><span>${points.length > 1 ? dateLabel(points.at(-1).time) : ""}</span></div>`;
}

$("#book-content").oninput = event => {
  if (event.target.id !== "chart-scrub") return;
  const player = +$("#filter-player").value;
  const index = event.target.valueAsNumber;
  const { time, rating } = progress.ratings[player < 0 ? chartPlayer : player].points[index];
  $(".chart .current")?.classList.remove("current");
  $(`.chart [data-point="${index}"]`).classList.add("current");
  $("#chart-value").textContent = dateLabel(time) + " · " + number(rating) + " points";
};

function rankings(label, items, none) {
  return `<section class="rankings"><h3>${label}</h3>${items.length ?
    '<div class="rank-row caption"><span>Name</span><span>Wins / Runs</span><span>Win rate</span></div>' +
    items.map(item => `<div class="rank-row"><span>${item.name}</span>
      <span>${item.wins} / ${item.count}</span><b>${percent(item.wins, item.count)}</b></div>`).join("")
    : `<p class="empty">${none}</p>`}</section>`;
}

function renderStats(runs, player, filter) {
  const { wins, longest, count, characters, enemies, teams } = summarize(runs, player);
  const extremes = n => characters.filter(c => c.count === n).map(c => c.name).join(", ");
  const usage = count ? `<p class="usage"><b>Most played</b> ${extremes(characters[0].count)}<br>
    <b>Least played</b> ${extremes(characters.at(-1).count)}</p>` : "";
  return `<div class="metrics">
    ${[["Runs", count], ["Wins", wins], ["Win rate", percent(wins, count)], ["Best streak", longest]]
      .map(([label, value]) => `<div><b>${value}</b>${label}</div>`).join("")}
    </div>
    <p class="form-note">Only logged expeditions count. Manual ticks don’t change win rates.</p>
    ${!filter || filter === "deep" ? `<section id="rating-chart">${renderChart(player)}</section>` : ""}
    ${rankings("Nightfarers", characters)}
    ${usage}
    ${rankings("Strongest teams", teams, "Log a duo or trio to compare teams.")}
    ${rankings("Toughest Nightlords", enemies, "No boss encounters logged yet.")}`;
}

$("#book-content").onchange = event => {
  if (event.target.id === "chart-player") {
    chartPlayer = +event.target.value;
    $("#rating-chart").innerHTML = renderChart(-1);
    $("#chart-player").focus({ preventScroll: true });
  }
};
