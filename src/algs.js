// OLL/PLL suggestions per hand and generated F2L. Every algorithm is checked on the simulator.
import { OLL, PLL, AUF } from './cfop.js';
import { solvedStickers, turn, invert } from './cube.js';
import DB from './algdata.js';

const words = (t) => t.split(' ').filter(Boolean);
export const run = (st, moves) => { const o = st.map((s) => ({ ...s })); moves.forEach((m) => turn(o, 3, m)); return o; };
export const reverse = (a) => a.slice().reverse().map(invert);
// reflect left <-> right: R<->L and directions flip; x and M keep theirs
export const mirror = (a) => a.map((t) => {
  if (t[0] === 'x' || t[0] === 'M') return t;
  const b = { R: 'L', L: 'R', r: 'l', l: 'r' }[t[0]] || t[0];
  return t.slice(1) === '2' ? `${b}2` : t.length > 1 ? b : `${b}'`;
});

const REF = solvedStickers(3);
const home = (st, test) => REF.every((r, i) => !test(r) || st[i].p.join() === r.p.join() && st[i].nm.join() === r.nm.join());
const lower = (r) => r.p[1] <= 0;
const GOAL = {
  F2L: (st) => home(st, lower),
  OLL: (st) => home(st, lower) && REF.every((r, i) => r.nm[1] !== 1 || st[i].nm[1] === 1),
  PLL: (st) => home(st, () => true),
};
export const TABLE = { OLL, PLL };
export const setupOf = (set, i) => reverse(set === 'F2L' ? F2L[i] : words(TABLE[set][i]));
const ROTS = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((a) => ['', 'y', 'y2', "y'"].map((b) => words(`${a} ${b}`)));
// rotation that puts the centres back after an algorithm containing y, d, x...
const CENTERS = REF.filter((r) => r.p.filter(Boolean).length === 1);
export const restore = (alg) => { const st = run(CENTERS, alg); return ROTS.find((r) => run(st, r).every((s, i) => s.p.join() === CENTERS[i].p.join())); };

// [pre, post] AUF with which `core` solves the case state, or null
export function fit(set, state, core, rot = restore(core)) {
  for (const pre of AUF) {
    const mid = run(state, [...words(pre), ...core, ...rot]);
    for (const post of set === 'PLL' ? AUF : ['']) if (GOAL[set](run(mid, words(post)))) return [words(pre), words(post)];
  }
  return null;
}

// Every stored algorithm for a case, best first. hand 'L' mirrors the mirror case's list.
export function suggest(set, i, hand) {
  const state = run(REF, setupOf(set, i));
  const src = hand === 'L' ? DB[set][DB.mirror[set][i]].map((a) => mirror(words(a))) : DB[set][i].map(words);
  return src.flatMap((core) => { const f = fit(set, state, core); return f ? [[...f[0], ...core, ...f[1]]] : []; });
}
// F2L 1-41, right slot. Numbering: SpeedSolving wiki, with its "37 = solved" entry skipped.
export const F2L = `U R U' R'|U' F' U F|F' U' F|R U R'|U' R U R' U2 R U' R'|U' r U' R' U R U r'|U' R U2 R' U2 R U' R'|r' U2 R2 U R2 U r|U' R U' R' U F' U' F|U' R U R' U R U R'|U' R U2 R' U F' U' F|R U' R' U R U' R' U2 R U' R'|U R U' R' U R U' R' F R' F' R|U' R U' R' U R U R'|R' D' R U' R' D R U R U' R'|R U' R' U2 F' U' F|R U2 R' U' R U R'|R' F R F' R U' R' U R U' R'|U R U2 R' U R U' R'|U' R U' R2 F R F' R U' R'|R U' R' U2 R U R'|r U' r' U2 r U r'|U F R' F' R U R U R'|F U R U' R' F' R U' R'|U' R' F R F' R U R'|U R U' R' F R' F' R|R U' R' U R U' R'|R U R' U' F R' F' R|R' F R F' U R U' R'|R U R' U' R U R'|U' R' F R F' R U' R'|U R U' R' U R U' R' U R U' R'|U' R U' R' U2 R U' R'|U R U R' U2 R U R'|U' R U R' U F' U' F|U F' U' F U' R U R'|R' F R F' R U' R' U R U' R' U2 R U' R'|R U' R' U' R U R' U2 R U' R'|R U' R' U R U2 R' U R U' R'|r U' r' U2 r U r' R U R'|R U' R' r U' r' U2 r U r'`.split('|').map(words);
export const PLL_NAMES = 'Aa Ab E F Ga Gb Gc Gd H Ja Jb Na Nb Ra Rb T Ua Ub V Y Z'.split(' ');
