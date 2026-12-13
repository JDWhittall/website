import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, collection, doc, getDocs, runTransaction, getAggregate, count, sum,
  query, where, orderBy, limit }
  from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore-lite.js";
import { checkVersion } from "./model.js";
import { loadCollection, remember, rememberSave } from "./cloud-cache.js";

export let auth;
let db;
export const signIn = () => signInWithPopup(auth, new GoogleAuthProvider());
export const signOut = () => auth.signOut();

const cacheKey = name => "gameshelf.cloud.v1." + db.app.options.projectId + "." + name;

async function records(request) {
  const snapshot = await getDocs(request);
  return snapshot.docs.map(row => ({ ...row.data(), id: row.id }));
}

function read(name) {
  const ref = collection(db, name);
  return loadCollection(cacheKey(name), {
    all: () => records(ref),
    summary: async () => (await getAggregate(ref, { size: count(), versions: sum("version") })).data(),
    edited: () => records(query(ref, where("version", ">", 1))),
    newest: name === "games" ? n => records(query(ref, orderBy("createdAt", "desc"), limit(n))) : null
  });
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
  rememberSave(cacheKey(name), { id, ...data });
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
  for (const [name, items] of Object.entries({ profiles, games })) {
    remember(cacheKey(name), items.map(row => ({ ...row, version: 1 })));
  }
}
