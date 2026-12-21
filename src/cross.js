// Optimal cross solver (4 edges on the D face) for 3x3: BFS distance table, then greedy descent.
import { FACES, ROT, cw, isMove, invert } from './cube.js';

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

// goal state for the cross on any face: the 4 edges touching that face, each with its sticker pointing out of it
const goalOf = (f) => {
  const a = FACES[f];
  return enc(states.map((st, i) => ({ st, i }))
    .filter(({ st }) => st.p[0] * a[0] + st.p[1] * a[1] + st.p[2] * a[2] === 2 && st.nm.every((v, k) => v === a[k]))
    .map(({ i }) => i));
};
const tables = {};
function table(f) {
  if (tables[f]) return tables[f];
  const GOAL = goalOf(f);
  const dist = tables[f] = new Uint8Array(24 ** 4).fill(255);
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

// Returns an array of move tokens for the cross on face `f` (default D), or null when the scramble has anything but plain face turns.
export function solveCross(scramble, f = 'D') {
  const toks = scramble.trim().split(/\s+/).filter(Boolean);
  if (!toks.length || !toks.every(isMove)) return null;
  const d = table(f), GOAL = goalOf(f);
  let s = GOAL;
  for (const t of toks) s = step(s, MOVES.find((m) => m.name === t).tab);
  return walk(s, f);
}

// descend the distance table from state `s` to the solved cross
function walk(s, f) {
  const d = table(f), GOAL = goalOf(f), out = [];
  let lastFace = -1;
  while (s !== GOAL) {
    const here = d[s];
    const m = MOVES.find((mv) => mv.face !== lastFace && !(OPP[mv.face] === lastFace && mv.face < lastFace) && d[step(s, mv.tab)] === here - 1);
    out.push(m.name); s = step(s, m.tab); lastFace = m.face;
  }
  return out;
}

// Shortest cross over the given faces ('U' = white cross, 'UDFBRL' = colour neutral). Returns { face, moves } or null.
export function bestCross(scramble, faces) {
  let best = null;
  for (const f of faces) {
    const moves = solveCross(scramble, f);
    if (!moves) return null;
    if (!best || moves.length < best.moves.length) best = { face: f, moves };
  }
  return best;
}

// merge neighbouring turns of the same face (R R -> R2, R R' -> nothing)
export function simplify(moves) {
  const out = [], q = (m) => (m.endsWith('2') ? 2 : m.endsWith("'") ? 3 : 1);
  for (const m of moves) {
    if (out.at(-1)?.[0] !== m[0]) { out.push(m); continue; }
    const t = (q(out.pop()) + q(m)) % 4;
    if (t) out.push(m[0] + SUFFIX[t - 1]);
  }
  return out;
}

// rotate the cube so face `f` is on the bottom, and rename the moves to match
const TO_D = { D: '', U: 'z2', F: "x'", B: 'x', R: 'z', L: "z'" };
export function onBottom(f, moves) {
  const r = TO_D[f];
  if (!r) return moves;
  const axis = FACES[ROT[r[0]]], t = r.endsWith('2') ? 2 : r.endsWith("'") ? 3 : 1;
  return [r, ...moves.map((m) => {
    let v = FACES[m[0]];
    for (let k = 0; k < t; k++) v = cw(axis, v);
    return Object.keys(FACES).find((n) => FACES[n].every((x, i) => x === v[i])) + m.slice(1);
  })];
}

// Turn any scramble into one whose optimal white cross is exactly `level` moves.
export function levelScramble(level, base) {
  const d = table('U'), pool = [];
  for (let c = 0; c < d.length; c++) if (d[c] === level) pool.push(c);
  const target = walk(pool[(Math.random() * pool.length) | 0], 'U').reverse().map(invert);
  return simplify([...base, ...solveCross(base.join(' '), 'U'), ...target]);
}
