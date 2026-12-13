import * as store from "./store.js";
import { setupCoverPicker } from "./cover-picker.js";
import { isCatalogueImage } from "./covers.js";
import { expandedPlayers, genres, key, matches, range, safeUrl, sortGames, unchanged } from "./model.js";
import { $, avatar, button, cover, dialog, el, icon, meta, modal, playerLabel, toast } from "./ui.js";

let library, visible = [], tab = "games";
const filters = $("#filters");
const profileView = () => location.hash === "#profiles";
const base = game => !game.parentId;
const parent = game => library.games.find(g => g.id === game.parentId);
const children = game => library.games.filter(g => g.parentId === game.id);
const owners = game => library.profiles.filter(p => game.ownerIds.includes(p.id));
const plural = (n, noun) => n + " " + noun + (n === 1 ? "" : "s");
const favouriteKey = "gameshelf.favourites";
const favourites = new Set();
try {
  for (const id of JSON.parse(localStorage.getItem(favouriteKey) || "[]")) favourites.add(id);
} catch {
  // Private browsing settings can disable storage. Keep the library readable.
}

function favourite(game) {
  const selected = favourites.has(game.id);
  const control = button("", () => {
    if (selected) favourites.delete(game.id);
    else favourites.add(game.id);
    try {
      localStorage.setItem(favouriteKey, JSON.stringify([...favourites]));
    } catch {
      toast("Browser storage is unavailable. Favourites will last until you reload.");
    }
    renderCards();
    const replacement = Array.from(document.querySelectorAll(".favourite")).find(b => b.dataset.id === game.id);
    (replacement ?? $(".tabs [aria-pressed=true]")).focus({ preventScroll: true });
  }, "favourite", "heart");
  control.dataset.id = game.id;
  control.title = selected ? "Remove from favourites" : "Add to favourites";
  control.setAttribute("aria-label", "Favourite " + game.name);
  control.setAttribute("aria-pressed", selected);
  return control;
}

function card(game, expanded) {
  const item = el("article", "card");
  const art = cover(game, library.games.indexOf(game));
  const info = el("div", "info");
  const heading = el("h2");
  heading.append(button(game.name, () => detail(game), "open"));
  const people = el("div", "owners");
  const list = owners(game);
  const stack = el("span", "stack");
  stack.append(...list.slice(0, 3).map(avatar));
  const names = list.map(p => p.name).join(", ");
  people.append(stack, el("span", "names", names || "Unknown owner"));
  people.title = names;
  const count = children(game).length;
  if (count) {
    const badge = el("span", "badge", "+" + count);
    badge.prepend(icon("layers"));
    badge.title = plural(count, "expansion");
    badge.setAttribute("aria-label", badge.title);
    people.append(badge);
  }
  info.append(heading, meta(game, expanded), people);
  if (game.parentId) info.prepend(el("div", "eyebrow", "Expansion · " + (parent(game)?.name ?? "Unknown game")));
  item.append(art, info, favourite(game));
  return item;
}

function detail(game, picked = false) {
  const content = el("div", "detail");
  const expansions = children(game);
  content.append(cover(game, library.games.indexOf(game)), meta(game, expandedPlayers(game, expansions)));
  if (game.genre) content.append(el("div", "genres", genres(game).join("  ·  ")));
  const links = el("div", "links");
  owners(game).forEach(p => {
    const link = button(p.name, () => byOwner(p));
    link.prepend(avatar(p));
    links.append(link);
  });
  content.append(el("h3", "", "Owned by"), links);
  if (game.description) content.append(el("p", "", game.description));
  if (game.notes) content.append(el("h3", "", "Notes"), el("p", "", game.notes));
  if (safeUrl(game.scoreSheet)) {
    const score = el("a", "", "Open score sheet ↗");
    score.href = game.scoreSheet;
    score.target = "_blank";
    score.rel = "noopener noreferrer";
    content.append(score);
  }
  const related = game.parentId ? [parent(game)].filter(Boolean) : expansions;
  if (related.length) {
    content.append(el("h3", "", game.parentId ? "Base game" : "Expansions"));
    related.forEach(g => {
      const link = button("", () => detail(g), "related");
      const label = el("span", "", g.name);
      if (g.players) label.append(el("small", "", playerLabel(g.players)));
      link.append(cover(g, library.games.indexOf(g)), label, icon("arrow"));
      content.append(link);
    });
  }
  const actions = el("div", "links");
  actions.append(button("Edit game", () => edit("game", game), "", "edit"));
  if (!game.parentId) actions.append(button("Add expansion", () => edit("game", null, game.id), "", "plus"));
  if (picked && visible.length > 1) actions.append(button("Pick again", () => pick(game), "primary", "shuffle"));
  content.append(actions);
  modal(game.name, content);
}

function pick(previous) {
  const pool = visible.filter(game => game !== previous);
  if (pool.length) detail(pool[Math.floor(Math.random() * pool.length)], true);
}
$("#pick").onclick = () => pick();

function options(select, values) {
  const previous = select.value;
  select.length = 1;
  values.forEach(([title, value]) => select.add(new Option(title, value)));
  select.value = previous;
  if (select.selectedIndex < 0) select.selectedIndex = 0;
}

function refresh() {
  $("#cover-credit").hidden = !library.games.some(g => isCatalogueImage(g.imageUrl));
  library.games.sort((a, b) => a.createdAt - b.createdAt);
  library.profiles.sort((a, b) => a.name.localeCompare(b.name));
  options(filters.elements.owner, library.profiles.map(p => [p.name, p.id]));
  const max = Math.min(999, Math.max(10, ...library.games.map(g => range(g.players)?.max ?? 0)));
  options(filters.elements.players, Array.from({ length: max }, (_, i) => [plural(i + 1, "player"), i + 1]));
  const allGenres = new Set(library.games.flatMap(genres));
  options(filters.elements.genre, [...allGenres].sort().map(name => [name, name]));
  render();
}

function renderCards() {
  const query = Object.fromEntries(new FormData(filters));
  const filtered = Object.values(query).some(Boolean);
  const expanded = new Map(library.games.filter(base).map(g => [g, expandedPlayers(g, children(g), query)]));
  const results = library.games.filter(g => matches(g, query, library.profiles, parent(g), expanded.get(g)));
  // Include a matching expansion directly when its base game doesn't match.
  const groups = {
    games: results.filter(g => base(g) || (filtered && !results.includes(parent(g)))),
    expansions: results.filter(g => !base(g)),
    favourites: results.filter(g => favourites.has(g.id))
  };
  visible = sortGames(groups[tab], $("#sort").value);
  document.querySelectorAll("[data-tab]").forEach(b => {
    b.setAttribute("aria-pressed", b.dataset.tab === tab);
  });
  $("#pick").disabled = !visible.length;
  $("#clear").hidden = !filtered;
  $("#count").textContent = filtered ? plural(visible.length, "result") : "";
  $("#cards").replaceChildren(...visible.map(game => card(game, expanded.get(game))));
  if (!visible.length) {
    const empty = el("div", "empty");
    if (filtered) empty.append(el("h2", "", "No matches"), "Try another filter or collection.");
    else if (tab === "favourites") empty.append(el("h2", "", "No favourites yet"), "Select a heart to save a favourite on this device.");
    else empty.append(el("h2", "", "No " + tab + " yet"), button("Add game", () => edit("game"), "", "plus"));
    $("#cards").append(empty);
  }
}

function byOwner(profile) {
  dialog.close();
  filters.reset();
  filters.elements.owner.value = profile.id;
  tab = "games";
  if (profileView()) location.hash = "library";
  else renderCards();
}

function render() {
  if (!library) return;
  const profiles = profileView();
  $("h1").textContent = profiles ? "Profiles" : "Game library";
  document.title = profiles ? "Profiles · Game library" : "Game library";
  document.querySelectorAll("nav a").forEach(a => {
    if (a.hash === (profiles ? "#profiles" : "#library")) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  $("#library").hidden = profiles;
  $("#profiles").hidden = !profiles;
  $("#pick").hidden = profiles;
  $("#add").disabled = false;
  $("#add").replaceChildren(icon("plus"), profiles ? "Add profile" : "Add game");
  const games = library.games.filter(base).length;
  const stats = [plural(games, "game"), plural(library.games.length - games, "expansion"), plural(library.profiles.length, "profile")];
  $("#summary").replaceChildren(...stats.map(s => el("span", "", s)));
  if (!profiles) return renderCards();
  $("#profiles").replaceChildren(...library.profiles.map(profile => {
    const row = el("article", "profile");
    const owned = library.games.filter(g => g.ownerIds.includes(profile.id));
    const count = owned.filter(base).length;
    const label = el("div");
    label.append(el("h2", "", profile.name), plural(count, "game") + " · " + plural(owned.length - count, "expansion"));
    const editButton = button("Edit", () => edit("profile", profile), "", "edit");
    row.append(avatar(profile), label, editButton, button("View games", () => byOwner(profile), "", "books"));
    return row;
  }));
  if (!library.profiles.length) $("#profiles").append(el("p", "", "Add a profile to record who owns each game."));
}

filters.onsubmit = e => e.preventDefault();
filters.oninput = renderCards;
$("#clear").onclick = () => { filters.reset(); renderCards(); };
$("#sort").onchange = renderCards;
document.querySelectorAll("[data-tab]").forEach(b => {
  b.onclick = () => { tab = b.dataset.tab; renderCards(); };
});
document.querySelectorAll(".view button").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll(".view button").forEach(v => v.setAttribute("aria-pressed", v === b));
    $("#cards").classList.toggle("list", b.dataset.icon === "list");
  };
});
window.onhashchange = render;
$("#add").onclick = () => edit(profileView() ? "profile" : "game");

async function authenticate() {
  try {
    if (!store.signedIn()) await store.signIn();
    return true;
  } catch (err) {
    toast("Google sign-in failed. " + (err.code || "Please try again."));
    return false;
  }
}

async function edit(type, record = null, parentId = "") {
  if (!await authenticate()) return;
  const isGame = type === "game";
  const collection = isGame ? "games" : "profiles";
  const form = $("#" + type + "-form").content.firstElementChild.cloneNode(true);
  const title = (record ? "Edit " : "Add ") + (parentId ? "expansion" : type);
  const error = el("div", "wide error");
  error.setAttribute("role", "alert");
  const submit = el("button", "primary wide", record ? "Save changes" : title);
  if (isGame) {
    const choices = form.querySelector("#choices");
    library.profiles.forEach(p => {
      const label = el("label");
      const box = el("input");
      box.type = "checkbox";
      box.name = "ownerIds";
      box.value = p.id;
      box.checked = record?.ownerIds.includes(p.id) ?? false;
      label.append(box, avatar(p), p.name);
      choices.append(label);
    });
    if (!library.profiles.length) {
      choices.append(button("Create a profile first", () => edit("profile"), "", "plus"));
      submit.disabled = true;
    }
    const select = form.elements.parentId;
    library.games.filter(base).filter(g => g !== record).forEach(g => select.add(new Option(g.name, g.id)));
    select.value = parentId;
    if (record && children(record).length) select.disabled = true;
  }
  if (record) {
    for (const control of form.elements) {
      if (control.name && control.type !== "checkbox") control.value = record[control.name] ?? "";
    }
  }
  if (isGame) setupCoverPicker(form);
  const notice = store.local ? "Local preview. Changes stay in this browser and won’t sync automatically." : "Changes will be public.";
  form.append(el("p", "wide notice", notice), error, submit);
  modal(title, form);
  form.elements.name.focus();
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    error.textContent = "";
    const fields = new FormData(form);
    const item = Object.fromEntries([...fields].map(([field, value]) => [field, value.trim()]));
    const fail = message => { error.textContent = message; error.scrollIntoView({ block: "nearest" }); };
    if (!item.name) return fail("Enter a name.");
    if (library[collection].some(r => record !== r && key(r.name) === key(item.name))) {
      return fail("That name already exists. Choose another or edit the existing " + type + ".");
    }
    for (const field of ["imageUrl", "avatarUrl", "scoreSheet"]) {
      if (item[field] && !safeUrl(item[field], field !== "scoreSheet")) return fail("Use a valid HTTPS link for each URL.");
    }
    if (isGame) {
      item.ownerIds = fields.getAll("ownerIds");
      item.parentId ||= "";
      if (!item.ownerIds.length) return fail("Select at least one owner.");
      for (const field of ["players", "playtime"]) {
        if (item[field] && !range(item[field])) return fail("Use a number or range for " + field + ", such as 2 or 2–4.");
      }
      item.createdAt = record?.createdAt ?? Date.now();
    }
    if (unchanged(record, item)) {
      dialog.close();
      toast("No changes to save");
      return;
    }
    item.id = record?.id ?? crypto.randomUUID();
    item.version = (record?.version ?? 0) + 1;
    submit.disabled = $("#close").disabled = true;
    submit.textContent = "Saving…";
    try {
      const updated = await store.save(collection, item, library);
      if (updated) library = updated;
      else if (record) Object.assign(record, item);
      else library[collection].push(item);
      dialog.close();
      if (!record && isGame) {
        filters.reset();
        tab = item.parentId ? "expansions" : "games";
        $("#sort").value = "recent";
      }
      refresh();
      toast(item.name + (store.local ? " saved in this browser" : " saved"));
    } catch (err) {
      fail("Could not save. " + err.message);
    } finally {
      submit.disabled = $("#close").disabled = false;
      submit.textContent = record ? "Save changes" : title;
    }
  };
}

async function start() {
  library = await store.connect(user => {
    $("#auth").hidden = false;
    $("#auth").textContent = user ? "Sign out" : "Sign in";
    $("#auth").title = user?.email || "Sign in with Google";
    $("#auth").onclick = user ? store.signOut : authenticate;
  });
  $("#mode").textContent = store.local ? "Local preview · Changes stay in this browser" : "Shared library · Favourites stay in this browser";
  if (new URLSearchParams(location.search).get("preview") === "local") {
    const shared = el("a", "", "Open shared library");
    shared.href = "./";
    $("#mode").append(" · ", shared);
  }
  if (!store.local && !library.games.length && !library.profiles.length) {
    const snapshot = await store.snapshot();
    const browser = store.browserCopy();
    const setup = $("#setup");
    setup.hidden = false;
    setup.append(el("p", "", "Your database is empty. Import a collection to make it public."));
    const source = el("select");
    source.setAttribute("aria-label", "Collection to import");
    const describe = data => data.games.length + " titles, " + data.profiles.length + " profiles";
    source.add(new Option("Original snapshot · " + describe(snapshot), "original"));
    if (browser) source.add(new Option("With browser edits · " + describe(browser), "browser"));
    setup.append(source);
    const startImport = button("Import library", async () => {
      startImport.disabled = source.disabled = true;
      try {
        if (!await authenticate()) return;
        await store.importLibrary(source.value === "browser" ? browser : snapshot);
        location.reload();
      } catch (error) {
        toast("Import failed. " + error.message);
      } finally {
        startImport.disabled = source.disabled = false;
      }
    }, "primary");
    setup.append(startImport);
  }
  refresh();
  const url = new URL(location.href);
  const add = url.searchParams.get("add");
  if (add === "game" || add === "profile") {
    url.searchParams.delete("add");
    if (add === "profile") url.hash = "profiles";
    history.replaceState(null, "", url);
    render();
    if (store.signedIn()) edit(add);
    else modal("Add " + add, button("Sign in with Google", () => edit(add)));
  }
}

start().catch(error => {
  $("#summary").textContent = "Unable to load the library.";
  $("#setup").hidden = false;
  const message = error.code === "permission-denied" && !store.local
    ? "Firestore denied access. Check that the default database exists and the library rules are published."
    : "Check your connection and library settings. " + error.message;
  $("#setup").replaceChildren(el("p", "", message),
    button("Try again", () => location.reload()));
  if (!store.local) {
    const preview = el("a", "", "Open local preview");
    preview.href = "?preview=local";
    $("#setup").append(" ", preview);
  }
});
