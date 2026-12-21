// White cross + 1-4 F2L pairs. The first pair is solved together with the cross (optimal X-cross);
// further pairs are added one at a time, each as the shortest insert that keeps the earlier work.
import { FACES, cw } from './cube.js';
import { simplify } from './cross.js';

// every (position, reference-sticker direction) of an edge or a corner: 24 each
const all = (zeros) => {
  const out = [], v = [-2, 0, 2];
  for (const x of v) for (const y of v) for (const z of v) {
    const p = [x, y, z];
    if (p.filter((c) => !c).length !== zeros) continue;
    p.forEach((c, i) => c && out.push({ p, nm: p.map((q, k) => (k === i ? Math.sign(q) : 0)) }));
  }
  return out;
};
const PIECES = [all(1), all(0)]; // 0 edges, 1 corners
const key = (s) => s.p.join() + '|' + s.nm.join();
const INDEX = PIECES.map((list) => new Map(list.map((s, i) => [key(s), i])));
const MOVES = [];
[...'URFDLB'].forEach((f, face) => ['', '2', "'"].forEach((suf, t) => {
  const a = FACES[f];
  const tab = PIECES.map((list, kind) => Uint8Array.from(list, ({ p, nm }) => {
    if (p[0] * a[0] + p[1] * a[1] + p[2] * a[2] === 2) for (let k = 0; k <= t; k++) { p = cw(a, p); nm = cw(a, nm); }
    return INDEX[kind].get(key({ p, nm }));
  }));
  MOVES.push({ name: f + suf, face, tab });
}));

const home = (kind, p, nm) => INDEX[kind].get(key({ p, nm }));
const CROSS = [[2, 2, 0], [-2, 2, 0], [0, 2, 2], [0, 2, -2]].map((p) => home(0, p, [0, 1, 0]));
const SLOTS = [[2, 2], [-2, 2], [-2, -2], [2, -2]].map(([x, z]) => [
  home(1, [x, 2, z], [0, 1, 0]), home(0, [x, 0, z], [Math.sign(x), 0, 0]),
]);

// distance table for 4 pieces
const cache = {};
function table(id, kinds, goal) {
  if (cache[id]) return cache[id];
  const dist = new Uint8Array(24 ** 4).fill(255), q = new Int32Array(24 ** 4);
  const start = goal.reduce((c, v) => c * 24 + v, 0);
  let h = 0, t = 0;
  dist[start] = 0; q[t++] = start;
  while (h < t) {
    const s = q[h++], d = dist[s] + 1;
    for (const { tab } of MOVES) {
      const n = tab[kinds[0]][(s / 13824) | 0] * 13824 + tab[kinds[1]][((s / 576) | 0) % 24] * 576
        + tab[kinds[2]][((s / 24) | 0) % 24] * 24 + tab[kinds[3]][s % 24];
      if (dist[n] === 255) { dist[n] = d; q[t++] = n; }
    }
  }
  return (cache[id] = dist);
}
const code = (a, b, c, d) => ((a * 24 + b) * 24 + c) * 24 + d;

// `scramble`: face turns with white on top. Returns moves (same orientation) for cross + `pairs` slots.
export function solveXCross(scramble, pairs) {
  const cross = table('c', [0, 0, 0, 0], CROSS);
  const two = SLOTS.map(([c, e], i) => [0, 2].map((k) => table(`${i}${k}`, [1, 0, 0, 0], [c, e, CROSS[k], CROSS[k + 1]])));
  const apply = (s, m) => s.map((v, i) => m.tab[i < 4 || i % 2 ? 0 : 1][v]); // [4 cross, corner, edge, ...]
  let state = [...CROSS, ...SLOTS.flat()];
  for (const t of scramble) state = apply(state, MOVES.find((m) => m.name === t));
  const h = (s, slots) => {
    let best = cross[code(s[0], s[1], s[2], s[3])];
    for (const i of slots) {
      const c = s[4 + i * 2], e = s[5 + i * 2];
      best = Math.max(best, two[i][0][code(c, e, s[0], s[1])], two[i][1][code(c, e, s[2], s[3])]);
    }
    return best;
  };
  const path = [], done = [], out = [];
  const dfs = (s, slots, left, last) => {
    const d = h(s, slots);
    if (d > left) return null;
    if (!d) return s;
    for (const m of MOVES) {
      if (m.face === last || (m.face % 3 === last % 3 && m.face < last)) continue;
      path.push(m.name);
      const r = dfs(apply(s, m), slots, left - 1, m.face);
      if (r) return r;
      path.pop();
    }
    return null;
  };
  while (done.length < pairs) {
    let found = null;
    for (let depth = 0; depth <= 16 && !found; depth++) {
      for (let i = 0; i < 4 && !found; i++) {
        if (done.includes(i)) continue;
        const r = dfs(state, [...done, i], depth, -9);
        if (r) found = { r, i };
      }
    }
    if (!found) return null;
    state = found.r; done.push(found.i); out.push(...path.splice(0));
  }
  return simplify(out);
}
