// Optimal cross solver (4 edges on the D face) for 3x3: BFS distance table, then greedy descent.
import { FACES, cw, isMove } from './cube.js';

const LETTERS = 'URFDLB';
const SUFFIX = ['', '2', "'"];
const key = (p, nm) => p.join() + '|' + nm.join();

// 24 edge states: (position, D-colour sticker normal)
const states = [], index = new Map();
for (let z = 0; z < 3; z++) {
  for (const sa of [-2, 2]) for (const sb of [-2, 2]) {
    const p = [0, 0, 0], ax = [0, 1, 2].filter((i) => i !== z);
    p[ax[0]] = sa; p[ax[1]] = sb;
    for (const i of ax) {
      const nm = [0, 0, 0]; nm[i] = Math.sign(p[i]);
      index.set(key(p, nm), states.length); states.push({ p, nm });
    }
  }
}

// one table per move: edge state -> edge state
const MOVES = [];
for (const f of LETTERS) for (let t = 1; t <= 3; t++) {
  const a = FACES[f], tab = new Uint8Array(24);
  states.forEach(({ p, nm }, i) => {
    let q = p, v = nm;
    if (p[0] * a[0] + p[1] * a[1] + p[2] * a[2] === 2) for (let k = 0; k < t; k++) { q = cw(a, q); v = cw(a, v); }
    tab[i] = index.get(key(q, v));
  });
  MOVES.push({ name: f + SUFFIX[t - 1], face: LETTERS.indexOf(f), tab });
}
const OPP = [3, 4, 5, 0, 1, 2];
const enc = (e) => ((e[0] * 24 + e[1]) * 24 + e[2]) * 24 + e[3];
const step = (code, tab) => {
  const d = code % 24, c = ((code / 24) | 0) % 24, b = ((code / 576) | 0) % 24, a = (code / 13824) | 0;
  return ((tab[a] * 24 + tab[b]) * 24 + tab[c]) * 24 + tab[d];
};

const GOAL = enc([[0, -2, 2], [2, -2, 0], [0, -2, -2], [-2, -2, 0]].map((p) => index.get(key(p, [0, -1, 0]))));
let dist = null;
function table() {
  if (dist) return dist;
  dist = new Uint8Array(24 ** 4).fill(255);
  const q = new Int32Array(200000);
  let h = 0, t = 0;
  dist[GOAL] = 0; q[t++] = GOAL;
  while (h < t) {
    const s = q[h++];
    for (const m of MOVES) {
      const n = step(s, m.tab);
      if (dist[n] === 255) { dist[n] = dist[s] + 1; q[t++] = n; }
    }
  }
  return dist;
}

// Returns an array of move tokens, or null when the scramble has anything but plain face turns.
export function solveCross(scramble) {
  const toks = scramble.trim().split(/\s+/).filter(Boolean);
  if (!toks.length || !toks.every(isMove)) return null;
  const d = table();
  let s = GOAL;
  for (const t of toks) s = step(s, MOVES.find((m) => m.name === t).tab);
  // `s` tracks where each cross edge went; solving means walking the distance table back to GOAL
  const out = [];
  let lastFace = -1;
  while (s !== GOAL) {
    const here = d[s];
    const m = MOVES.find((mv) => mv.face !== lastFace && !(OPP[mv.face] === lastFace && mv.face < lastFace) && d[step(s, mv.tab)] === here - 1);
    out.push(m.name); s = step(s, m.tab); lastFace = m.face;
  }
  return out;
}
