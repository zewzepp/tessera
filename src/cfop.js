// CFOP solution: optimal cross on the bottom, F2L with standard triggers, then 1-look OLL and PLL.
import { FACES, solvedStickers, turn } from './cube.js';
import { bestCross, onBottom, simplify } from './cross.js';

export const OLL = `R U2 R2 F R F' U2 R' F R F'|F R U R' U' F' f R U R' U' f'|f R U R' U' f' U' F R U R' U' F'|f R U R' U' f' U F R U R' U' F'|r' U2 R U R' U r|r U2 R' U' R U' r'|r U R' U R U2 r'|r' U' R U' R' U2 r|R U R' U' R' F R2 U R' U' F'|R U R' U R' F R F' R U2 R'|r U R' U R' F R F' R U2 r'|M' R' U' R U' R' U2 R U' M|F U R U' R2 F' R U R U' R'|R' F R U R' F' R F U' F'|r' U' r R' U' R U r' U r|r U r' R U R' U' r U' r'|R U R' U R' F R F' U2 R' F R F'|r U R' U R U2 r2 U' R U' R' U2 r|M U R U R' U' M' R' F R F'|M U R U R' U' M2 U R U' r'|R U2 R' U' R U R' U' R U' R'|R U2 R2 U' R2 U' R2 U2 R|R2 D' R U2 R' D R U2 R|r U R' U' r' F R F'|F' r U R' U' r' F R|R U2 R' U' R U' R'|R U R' U R U2 R'|r U R' U' M U R U' R'|R U R' U' R U' R' F' U' F R U R'|F R' F R2 U' R' U' R U R' F2|R' U' F U R U' R' F' R|L U F' U' L' U L F L'|R U R' U' R' F R F'|R U R2 U' R' F R U R U' F'|R U2 R2 F R F' R U2 R'|L' U' L U' L' U L U L F' L' F|F R' F' R U R U' R'|R U R' U R U' R' U' R' F R F'|L F' L' U' L U F U' L'|R' F R U R' U' F' U R|R U R' U R U2 R' F R U R' U' F'|R' U' R U' R' U2 R F R U R' U' F'|f' L' U' L U f|f R U R' U' f'|F R U R' U' F'|R' U' R' F R F' U R|R' U' R' F R F' R' F R F' U R|F R U R' U' R U R' U' F'|r U' r2 U r2 U r2 U' r|r' U r2 U' r2 U' r2 U r'|F U R U' R' U R U' R' F'|R U R' U R U' B U' B' R'|r' U' R U' R' U R U' R' U2 r|r U R' U R U' R' U R U2 r'|R U2 R2 U' R U' R' U2 F R F'|r U r' U R U' R' U R U' R' r U' r'|R U R' U' M' U R U' r'`.split('|');
export const PLL = `x R' U R' D2 R U' R' D2 R2 x'|x R2 D2 R U R' D2 R U' R x'|x' R U' R' D R U R' D' R U R' D R U' R' D' x|R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R|R2 U R' U R' U' R U' R2 U' D R' U R D'|R' U' R U D' R2 U R' U R U' R U' R2 D|R2 U' R U' R U R' U R2 U D' R U' R' D|R U R' U' D R2 U' R U' R' U R' U R2 D'|M2 U M2 U2 M2 U M2|x R2 F R F' R U2 r' U r U2 x'|R U R' F' R U R' U' R' F R2 U' R'|R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'|R' U R U' R' F' U' F R U R' F R' F' R U' R|R U' R' U' R U R D R' U' R D' R' U2 R'|R' U2 R U2 R' F R U R' U' R' F' R2|R U R' U' R' F R2 U' R' U' R U R' F'|M2 U M U2 M' U M2|M2 U' M U2 M' U' M2|R' U R' U' y R' F' R2 U' R' U R' F R F y'|F R U' R' U' R U R' F' R U R' U' R' F R F'|M' U M2 U M2 U M' U2 M2`.split('|');
export const AUF = ['', 'U', 'U2', "U'"];

const words = (t) => t.split(' ').filter(Boolean);
const run = (st, tokens) => {
  const out = st.map((s) => ({ ...s }));
  tokens.forEach((t) => turn(out, 3, t));
  return out;
};
const same = (a, b) => a.p.every((v, i) => v === b.p[i]) && a.nm.every((v, i) => v === b.nm[i]);

// F2L triggers: open a slot, move the top layer, close it. Each one disturbs a single slot.
const TRIGGERS = [];
for (const x of ['R', "R'", 'L', "L'", 'F', "F'", 'B', "B'"]) {
  const back = x.endsWith("'") ? x[0] : `${x}'`;
  for (const u of ['U', 'U2', "U'"]) TRIGGERS.push([x, u, back]);
}
const MACROS = [['U'], ['U2'], ["U'"], ...TRIGGERS];

// `scramble`: face turns. `faces`: allowed cross colours. Returns [{ label, moves }].
export function solveCFOP(scramble, faces = 'U') {
  const cross = bestCross(scramble, faces);
  if (!cross) return null;
  const first = onBottom(cross.face, cross.moves);
  const rot = /^[xyz]/.test(first[0] || '') ? [first[0]] : [];
  const ref = run(solvedStickers(3), rot); // the solved cube, held cross-down
  let cur = run(solvedStickers(3), [...words(scramble), ...first]);
  const stages = [{ label: 'Cross', moves: first }];
  const add = (label, moves) => { cur = run(cur, moves); if (moves.length) stages.push({ label, moves: simplify(moves) }); };
  const where = (test) => ref.map((s, i) => (test(s.p) ? i : -1)).filter((i) => i >= 0);
  // corner + edge of each slot
  const slots = [[2, 2], [-2, 2], [-2, -2], [2, -2]].map(([x, z]) => where((p) => p[0] === x && p[2] === z && p[1] < 2));
  const solved = (st, ids) => ids.every((i) => same(st[i], ref[i]));
  const slotOf = MACROS.map((m) => {
    const after = run(ref, m);
    return slots.findIndex((ids) => !solved(after, ids));
  });
  const todo = new Set([0, 1, 2, 3].filter((i) => !solved(cur, slots[i])));
  let pair = 4 - todo.size;

  // shortest trigger sequence for one pair that leaves finished slots alone (Dijkstra, 576 states)
  const insert = (t) => {
    const key = (st) => st.map((s) => `${s.p}/${s.nm}`).join(';');
    const goal = key(slots[t].map((i) => ref[i]));
    const queue = [[{ st: slots[t].map((i) => cur[i]), moves: [] }]], seen = new Set();
    for (let cost = 0; cost < queue.length; cost++) {
      for (const { st, moves } of queue[cost] || []) {
        const k = key(st);
        if (seen.has(k)) continue;
        seen.add(k);
        if (k === goal) return moves;
        MACROS.forEach((m, j) => {
          if (slotOf[j] >= 0 && !todo.has(slotOf[j])) return;
          (queue[cost + m.length] ||= []).push({ st: run(st, m), moves: [...moves, ...m] });
        });
      }
    }
    return null;
  };
  while (todo.size) {
    let best = null;
    for (const t of todo) {
      const moves = insert(t);
      if (moves && (!best || moves.length < best.moves.length)) best = { t, moves };
    }
    if (!best) return null;
    todo.delete(best.t);
    add(`F2L ${++pair}`, best.moves);
  }

  const lower = where((p) => p[1] <= 0);
  const top = ref.map((s, i) => (s.p[1] === 2 && s.nm[1] === 1 ? i : -1)).filter((i) => i >= 0);
  const oriented = (st) => solved(st, lower) && top.every((i) => st[i].nm[1] === 1);
  const finish = (label, algs, done, after) => {
    if (done(cur)) return true;
    for (const alg of algs) for (const a of AUF) for (const b of after) {
      const moves = words(`${a} ${alg} ${b}`);
      if (done(run(cur, moves))) { add(label, moves); return true; }
    }
    return false;
  };
  if (!finish('OLL', OLL, oriented, [''])) return null;
  const all = ref.map((_, i) => i);
  if (!finish('PLL', ['', ...PLL], (st) => solved(st, all), AUF)) return null;
  return stages;
}
