import { firebaseConfig } from "./firebase-config.js";
import { checkVersion } from "./model.js";

// Local preview must be explicit. A failed Firestore request must never redirect writes.
export const local = !firebaseConfig || new URLSearchParams(globalThis.location?.search).get("preview") === "local";
const storageKey = "gameshelf.library.v1";
let cloud;

export function browserCopy() {
  try {
    return JSON.parse(localStorage.getItem(storageKey));
  } catch {
    return null;
  }
}

export async function snapshot() {
  const response = await fetch("./library.json");
  if (!response.ok) throw new Error("Could not load library.json.");
  return response.json();
}

export async function connect(onAuth) {
  if (local) return browserCopy() ?? snapshot();
  cloud = await import("./cloud.js");
  return cloud.connect(firebaseConfig, onAuth);
}

export const signedIn = () => local || !!cloud?.auth?.currentUser;
export const signIn = () => cloud.signIn();
export const signOut = () => cloud.signOut();
export const importLibrary = library => cloud.importLibrary(library);

export async function save(collection, item, library) {
  if (!local) return cloud.save(collection, item);
  return saveLocal(collection, item, library);
}

export function saveLocal(collection, item, library) {
  // Read the latest copy so edits to different records in other tabs survive.
  const write = () => {
    const latest = JSON.parse(localStorage.getItem(storageKey)) ?? library;
    const records = latest[collection];
    const index = records.findIndex(row => row.id === item.id);
    checkVersion(records[index], item);
    const updated = records.slice();
    updated[index === -1 ? records.length : index] = item;
    const next = { ...latest, [collection]: updated };
    localStorage.setItem(storageKey, JSON.stringify(next));
    return next;
  };
  return navigator.locks ? navigator.locks.request(storageKey, write) : write();
}
