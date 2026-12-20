const KEY = 'subzero.v1';

export const EVENTS = [
  { id: '333', name: '3x3', cubing: '333', n: 3 },
  { id: '222', name: '2x2', cubing: '222', n: 2 },
  { id: '444', name: '4x4', cubing: '444', n: 4 },
  { id: '555', name: '5x5', cubing: '555', n: 5 },
  { id: '666', name: '6x6', cubing: '666', n: 6 },
  { id: '777', name: '7x7', cubing: '777', n: 7 },
  { id: '333oh', name: '3x3 one-handed', cubing: '333oh', n: 3 },
  { id: '333bf', name: '3x3 blindfolded', cubing: '333bf', n: 3 },
  { id: 'pyram', name: 'Pyraminx', cubing: 'pyram' },
  { id: 'skewb', name: 'Skewb', cubing: 'skewb' },
  { id: 'minx', name: 'Megaminx', cubing: 'minx' },
  { id: 'sq1', name: 'Square-1', cubing: 'sq1' },
  { id: 'clock', name: 'Clock', cubing: 'clock' },
];

const DEF = {
  hold: 300, phases: 1, solving: 'decimals', inspection: 0, decimals: 3, scrSize: 'm',
  dark: true, dim: 35, blur: 0, keepOn: true, range: 50, ao: 'Ao12', inspLast: 15,
};

function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch {}
  d = d || {};
  return {
    settings: { ...DEF, ...(d.settings || {}) },
    sessions: d.sessions || [],
    current: d.current || null,
    event: d.event || '333',
    last: d.last || {},
  };
}

export const D = load();
let t = 0;
export const saveNow = () => { clearTimeout(t); try { localStorage.setItem(KEY, JSON.stringify(D)); } catch {} };
export const save = () => { clearTimeout(t); t = setTimeout(saveNow, 250); };
window.addEventListener('pagehide', saveNow);

export const event = () => EVENTS.find((e) => e.id === D.event) || EVENTS[0];
export const sess = () => D.sessions.find((s) => s.id === D.current);

export function newSession(eventId, name) {
  const s = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, event: eventId, solves: [] };
  D.sessions.push(s);
  return s;
}

export function ensureSession(eventId) {
  let s = D.sessions.find((x) => x.id === D.last[eventId] && x.event === eventId)
    || D.sessions.find((x) => x.event === eventId);
  if (!s) s = newSession(eventId, 'Session 1');
  D.current = s.id;
  D.last[eventId] = s.id;
  D.event = eventId;
  save();
  return s;
}

const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('subzero', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => {
  const db = await idb();
  return new Promise((res, rej) => {
    const t2 = db.transaction('kv', mode);
    const req = fn(t2.objectStore('kv'));
    t2.oncomplete = () => res(req && req.result);
    t2.onerror = () => rej(t2.error);
  });
};
export const kvSet = (k, v) => tx('readwrite', (s) => s.put(v, k));
export const kvGet = (k) => tx('readonly', (s) => s.get(k));
export const kvDel = (k) => tx('readwrite', (s) => s.delete(k));
