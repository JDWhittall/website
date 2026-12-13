import { safeUrl } from "./model.js";

const paths = {
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4",
  moon: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  books: "M4 4v16M8 4v16M12 5v15M16 4l4 15",
  people: "M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M8.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M16 3.5a3.5 3.5 0 0 1 0 6.6M18 13.5a5 5 0 0 1 4 4.9V20",
  user: "M12 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M4.5 21v-1a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6v1",
  shuffle: "M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q2.5 0 5-3.5M14 9.5Q16.5 6 19 6h2m-3-3 3 3-3 3",
  plus: "M5 12h14M12 5v14", x: "M5 5l14 14M5 19 19 5",
  tag: "M3 4q0-1 1-1h8l9 9q1 1 0 2l-7 7q-1 1-2 0l-9-9ZM8 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6",
  clock: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 6.5V12l3.5 2",
  heart: "M20.5 5.8a5.6 5.6 0 0 0-8-.1l-.5.6-.6-.6a5.6 5.6 0 0 0-8 8L12 22l8.5-8.3a5.6 5.6 0 0 0 0-7.9Z",
  sort: "M7 20V4L3 8m4-4 4 4m6-4v16l-4-4m4 4 4-4",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5",
  layers: "M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5",
  edit: "M15 5l4 4M3 21l1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20Z",
  arrow: "M5 12h14m-6-6 6 6-6 6"
};

export const $ = s => document.querySelector(s);
export function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
export function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}
export function button(text, action, className, symbol) {
  const node = el("button", className, text);
  node.type = "button";
  node.onclick = action;
  if (symbol) node.prepend(icon(symbol));
  return node;
}
export function avatar(profile) {
  const node = el("span", "avatar", profile.name.slice(0, 1).toUpperCase());
  node.title = profile.name;
  const src = safeUrl(profile.avatarUrl, true);
  if (src) {
    const img = el("img");
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => img.remove();
    img.src = src;
    node.append(img);
  }
  return node;
}
export function cover(game, index) {
  const art = el("div", "art tone-" + (index % 8));
  const src = safeUrl(game.imageUrl, true);
  const fallback = () => art.replaceChildren(icon("books"));
  if (src) {
    const img = el("img");
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.onerror = fallback;
    img.src = src;
    art.append(img);
  } else fallback();
  return art;
}
const format = value => value.replace(/\s*[-–—]\s*/, "–");
export const playerLabel = value => format(value) + (value === "1" ? " player" : " players");

export function meta(game, expanded) {
  const row = el("div", "meta");
  function add(symbol, value) {
    const group = el("span", "", value);
    group.prepend(icon(symbol));
    row.append(group);
    return group;
  }
  if (game.players) add("people", playerLabel(game.players));
  if (game.playtime) add("clock", format(game.playtime) + " min");
  if (expanded) {
    const { min, max } = expanded;
    const players = min === max ? min : min + "–" + max;
    add("layers", players + " with expansion").className = "expanded";
  }
  return row;
}

let timer;
export function toast(message) {
  clearTimeout(timer);
  $("#toast").textContent = message;
  timer = setTimeout(() => { $("#toast").textContent = ""; }, 3600);
}
export const dialog = $("dialog");
export function modal(title, ...children) {
  const heading = el("h2", "", title);
  heading.id = "title";
  $("#body").replaceChildren(heading, ...children);
  dialog.showModal();
  dialog.scrollTop = 0;
  $("#close").focus();
}
$("#close").onclick = () => dialog.close();
dialog.oncancel = e => { if ($("#close").disabled) e.preventDefault(); };
dialog.onclick = e => {
  if (e.target === dialog && !$("#close").disabled) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  }
};
document.querySelectorAll("[data-icon]").forEach(node => node.prepend(icon(node.dataset.icon)));

const theme = $("#theme");
function renderThemeButton() {
  const light = document.documentElement.dataset.theme === "light";
  theme.replaceChildren(icon(light ? "moon" : "sun"));
  theme.title = light ? "Switch to dark mode" : "Switch to light mode";
  theme.setAttribute("aria-label", theme.title);
}
theme.onclick = () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  renderThemeButton();
  try {
    localStorage.setItem("gamelist.theme", root.dataset.theme);
  } catch {
    toast("Browser storage is unavailable. This theme will last until you reload.");
  }
};
renderThemeButton();
