import { $, button, el, icon } from "./ui.js";
import { safeUrl } from "./model.js";
import { lookupCovers } from "./covers.js";

const picker = $("#cover-picker");
const search = $("#cover-search");
const query = search.querySelector("input");
const status = $("#cover-status");
const results = $("#cover-results");
const choice = $("#cover-choice");
const use = $("#use-cover");
let current, selected, target;

function choose(cover, tile) {
  results.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
  tile?.setAttribute("aria-pressed", "true");
  selected = cover;
  use.disabled = !selected;
  choice.textContent = cover
    ? [cover.name, cover.edition].filter(Boolean).join(" · ")
    : "Choose the box that matches your edition.";
}

function resultTile(cover) {
  const tile = button("", () => choose(cover, tile), "cover-tile");
  tile.setAttribute("aria-pressed", "false");
  tile.disabled = true;
  const image = el("img");
  image.alt = "";
  image.loading = "lazy";
  image.referrerPolicy = "no-referrer";
  image.onload = () => { tile.disabled = false; };
  image.onerror = () => {
    if (tile.parentNode !== results) return;
    tile.remove();
    if (!results.childElementCount) status.textContent = "Images failed to load. Try another search.";
  };
  image.src = cover.image;
  tile.append(image, el("span", "", cover.name));
  if (cover.edition) tile.append(el("small", "", cover.edition));
  return tile;
}

async function find() {
  current?.abort();
  const controller = new AbortController();
  current = controller;
  choose(null);
  results.replaceChildren();
  const term = query.value.trim();
  if (!term) {
    status.textContent = "Enter a game name or paste a game link.";
    return;
  }
  status.textContent = "Looking for editions…";
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const covers = await lookupCovers(term, controller.signal);
    if (current !== controller) return;
    status.textContent = covers.length
      ? "English editions first"
      : "No covers found. Try another name or paste a game link.";
    if (!covers.length && !/^(https?:|bgg[: #])/i.test(term)) {
      const link = el("a", "", "Find the game on BoardGameGeek ↗");
      link.href = "https://boardgamegeek.com/search/boardgame?q=" + encodeURIComponent(term);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      status.append(" ", link);
    }
    results.replaceChildren(...covers.map(resultTile));
    results.scrollTop = 0;
  } catch (error) {
    if (current !== controller) return;
    status.textContent = controller.signal.aborted ? "Search timed out. Try again."
      : error instanceof TypeError ? "Couldn’t reach the catalogue. Check your connection or paste an image URL."
      : error.message;
  } finally {
    clearTimeout(timeout);
  }
}

search.onsubmit = event => {
  event.preventDefault();
  find();
};
$("#cover-close").onclick = () => picker.close();
picker.onclose = () => {
  if (picker.open) return;
  current?.abort();
  current = null;
  target = null;
  results.replaceChildren();
};
use.onclick = () => {
  if (!selected || !target) return;
  target.value = selected.image;
  target.dispatchEvent(new Event("change", { bubbles: true }));
  picker.close();
};

export function setupCoverPicker(form) {
  const url = form.elements.imageUrl;
  const preview = form.querySelector(".cover-field img");
  const open = form.querySelector(".find-cover");
  open.prepend(icon("search"));
  function refreshPreview() {
    const src = safeUrl(url.value.trim(), true);
    preview.hidden = !src;
    if (src) preview.src = src;
    else preview.removeAttribute("src");
  }
  preview.referrerPolicy = "no-referrer";
  preview.onerror = () => { preview.hidden = true; };
  url.onchange = refreshPreview;
  refreshPreview();
  open.onclick = () => {
    target = url;
    query.value = form.elements.name.value.trim();
    const focusQuery = !query.value || !matchMedia("(pointer: coarse)").matches;
    query.autofocus = focusQuery;
    picker.showModal();
    if (focusQuery) query.select();
    find();
  };
}
