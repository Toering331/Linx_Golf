// Live group rounds: the only part of Linx Golf that talks to Firebase.
// Built into /live.js (see README). The protection is in firestore.rules, not in these settings.
import {initializeApp} from 'firebase/app';
import {initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, signInAnonymously, connectAuthEmulator} from 'firebase/auth';
import {initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, doc, collection,
  getDocFromServer, getDocsFromServer, onSnapshot, updateDoc, deleteDoc, runTransaction, serverTimestamp} from 'firebase/firestore';

const CONFIG = {
  apiKey: 'AIzaSyAv6KYbc5HOuQQTTtZkzHFHGX7YksSHG4Y',
  authDomain: 'linx-golf-app-e00f1.firebaseapp.com',
  projectId: 'linx-golf-app-e00f1',
  appId: '1:23748893189:web:2372526286d17b195b1a6c'
};
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0 or 1: easy to read out loud
const MAX_PLAYERS = 8, WAIT = 15000;
const BLANK = ','.repeat(17);

let auth, db;
function init() {
  if (db) return;
  const app = initializeApp(CONFIG);
  auth = initializeAuth(app, {persistence: [indexedDBLocalPersistence, browserLocalPersistence]});
  db = initializeFirestore(app, {localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()})});
  if (globalThis.LINX_EMULATOR) { // tests only
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});
    connectFirestoreEmulator(db, '127.0.0.1', 8085);
  }
}
const fail = code => Object.assign(new Error(code), {code});
const limit = p => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(fail('no-signal')), WAIT); })]).finally(() => clearTimeout(t)); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const roundRef = code => doc(db, 'rounds', code);
const playersRef = code => collection(db, 'rounds', code, 'players');
const playerRef = (code, uid) => doc(db, 'rounds', code, 'players', uid);
const newPlayer = (me, num) => ({name: me.name, tees: me.tees, num, t0: null, cards: BLANK, s: BLANK, mull: 0, at: serverTimestamp()});

async function signIn() {
  init();
  await auth.authStateReady();
  if (!auth.currentUser) await limit(signInAnonymously(auth));
  return auth.currentUser.uid;
}
function newCode() {
  const out = [], a = new Uint8Array(1);
  while (out.length < 6) { crypto.getRandomValues(a); if (a[0] < 248) out.push(LETTERS[a[0] % 31]); }
  return out.join('');
}

async function create(settings, me) {
  const uid = await signIn(), code = newCode();
  await limit(runTransaction(db, async t => {
    t.set(roundRef(code), {host: uid, ...settings, starter: false, open: true, n: 1, created: serverTimestamp()});
    t.set(playerRef(code, uid), newPlayer(me, 1));
  }));
  return {code, uid, num: 1};
}
// The round's settings, plus this phone's own player if it has already joined.
async function find(code) {
  const uid = await signIn();
  const [r, ps] = await limit(Promise.all([getDocFromServer(roundRef(code)), getDocsFromServer(playersRef(code))]));
  if (!r.exists()) throw fail('no-round');
  const mine = ps.docs.find(d => d.id === uid);
  return {uid, round: r.data(), mine: mine ? mine.data() : null, full: ps.size >= MAX_PLAYERS || r.data().n >= 12};
}
async function join(code, me) {
  // Two phones can ask for the same player number at once. One is refused, so look again and retry.
  for (let i = 0; ; i++) {
    const f = await find(code);
    if (f.mine) return {uid: f.uid, num: f.mine.num};
    if (!f.round.open) throw fail('closed');
    if (f.full) throw fail('full');
    try {
      const num = await limit(runTransaction(db, async t => {
        const n = (await t.get(roundRef(code))).data().n + 1;
        t.update(roundRef(code), {n});
        t.set(playerRef(code, f.uid), newPlayer(me, n));
        return n;
      }));
      return {uid: f.uid, num};
    } catch (e) {
      if (i >= 5 || e.code === 'no-signal') throw e;
      await pause(150 * (i + 1) + Math.random() * 200);
    }
  }
}
// Resolves once the server has the change. With no signal it stays queued on this phone.
const push = (code, uid, data) => updateDoc(playerRef(code, uid), {...data, at: serverTimestamp()});
const remove = (code, uid) => limit(deleteDoc(playerRef(code, uid)));
const setOpen = (code, open) => limit(updateDoc(roundRef(code), {open}));

function watch(code, onRound, onPlayers, onError) {
  const a = onSnapshot(roundRef(code), s => { if (s.exists()) onRound(s.data()); }, onError);
  const b = onSnapshot(playersRef(code), {includeMetadataChanges: true}, s => onPlayers(
    s.docs.map(d => ({uid: d.id, ...d.data(), at: d.data().at ? d.data().at.toMillis() : null})), s.metadata.fromCache), onError);
  return () => { a(); b(); };
}

globalThis.LinxLive = {signIn, create, find, join, push, remove, setOpen, watch};
