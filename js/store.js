// Do backend: Firebase (asli) aur localStorage (demo/test).
import { firebaseConfig } from '../config.js';

export const DEMO = !firebaseConfig.apiKey;
const V = 'https://www.gstatic.com/firebasejs/13.5.1/';

function demoStore() {
  const KEY = 'whcc-demo-v2';
  let db = {}, who = null, listener = () => {};
  try { db = JSON.parse(localStorage.getItem(KEY)) || {}; who = localStorage.getItem(KEY + '-who'); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
  const people = Object.fromEntries([['owner', 'Demo Owner'], ['asha', 'Demo Asha'], ['bala', 'Demo Bala'], ['chand', 'Demo Chand'], ['dev', 'Demo Dev'], ['esha', 'Demo Esha']]
    .map(([uid, name]) => [uid, { uid, name, email: `${uid}@demo` }]));
  const emit = () => listener(people[who] || null);
  return {
    people,
    async init(cb) { listener = cb; emit(); },
    async signIn(id = 'owner') { who = id; try { localStorage.setItem(KEY + '-who', id); } catch {} emit(); },
    async signOut() { who = null; try { localStorage.removeItem(KEY + '-who'); } catch {} emit(); },
    async isOwner() { return who === 'owner'; },
    async get(c, id) { const d = db[c]?.[id]; return d ? { ...d, id } : null; },
    async list(c, field, value, op = '==') {
      return Object.entries(db[c] || {}).map(([id, d]) => ({ ...d, id })).filter(d => !field || (op === '!=' ? d[field] !== value : d[field] === value));
    },
    async batch(ops) {
      for (const [op, c, id, data] of ops) {
        db[c] ||= {};
        if (op === 'del') delete db[c][id];
        else if (op === 'create' && db[c][id]) throw Object.assign(new Error('exists'), { code: 'permission-denied' });
        else db[c][id] = structuredClone(op === 'update' ? { ...db[c][id], ...data } : data);
      }
      save();
    }
  };
}

async function fireStore() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')
  ]);
  const app = initializeApp(firebaseConfig), auth = A.getAuth(app), db = F.getFirestore(app);
  const ref = (c, id) => F.doc(db, c, id);
  return {
    async init(cb) { A.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, name: u.displayName || u.email, email: u.email } : null)); },
    // Redirect nahi: web.app address par Chrome use poora nahi hone deta.
    async signIn() { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); },
    // Logout ke baad page naya load, warna agla sign in auth/internal-error deta hai.
    async signOut() { await A.signOut(auth); location.reload(); },
    // Owner email sirf Firestore rules mein hai; yeh read sirf owner ko milti hai.
    async isOwner() { try { await F.getDoc(ref('ownercheck', 'me')); return true; } catch { return false; } },
    async get(c, id) { const s = await F.getDoc(ref(c, id)); return s.exists() ? { ...s.data(), id } : null; },
    async list(c, field, value, op = '==') {
      const q = field ? F.query(F.collection(db, c), F.where(field, op, value)) : F.collection(db, c);
      return (await F.getDocs(q)).docs.map(d => ({ ...d.data(), id: d.id }));
    },
    async batch(ops) {
      const b = F.writeBatch(db);
      for (const [op, c, id, data] of ops) {
        if (op === 'del') b.delete(ref(c, id));
        else if (op === 'update') b.update(ref(c, id), data);
        else b.set(ref(c, id), data);
      }
      await b.commit();
    }
  };
}
export const createStore = async () => DEMO ? demoStore() : fireStore();
