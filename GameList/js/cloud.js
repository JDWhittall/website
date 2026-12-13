import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, collection, doc, getDocs, runTransaction }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore-lite.js";
import { checkVersion } from "./model.js";

export let auth;
let db;
export const signIn = () => signInWithPopup(auth, new GoogleAuthProvider());
export const signOut = () => auth.signOut();

async function read(name) {
  const snapshot = await getDocs(collection(db, name));
  return snapshot.docs.map(row => ({ ...row.data(), id: row.id }));
}

export async function connect(config, onAuth) {
  const app = initializeApp(config);
  auth = getAuth(app);
  db = getFirestore(app);
  onAuthStateChanged(auth, onAuth);
  const [games, profiles] = await Promise.all([read("games"), read("profiles")]);
  return { games, profiles };
}

export async function save(name, { id, ...data }) {
  const ref = doc(db, name, id);
  await runTransaction(db, async tx => {
    const current = await tx.get(ref);
    checkVersion(current.data(), data);
    tx.set(ref, data);
  });
}

// Read every destination before writing. A collision aborts the entire import.
export async function importLibrary({ profiles, games }) {
  const rows = [
    ...profiles.map(row => ["profiles", row]),
    ...games.map(row => ["games", row])
  ];
  await runTransaction(db, async tx => {
    const refs = rows.map(([name, row]) => doc(db, name, row.id));
    const current = await Promise.all(refs.map(ref => tx.get(ref)));
    if (current.some(snap => snap.exists())) throw new Error("Already imported. Reload the library.");
    rows.forEach(([, { id, ...data }], i) => tx.set(refs[i], { ...data, version: 1 }));
  });
}
