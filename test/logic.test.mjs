import test from 'node:test';
import assert from 'node:assert/strict';
import { ao, bestAo, fmt, solveStr } from '../src/stats.js';
import { applyScramble, solvedStickers } from '../src/cube.js';

const S = (...t) => t.map((x) => ({ t: x * 1000, pen: 0 }));
const dnf = { t: 9000, pen: -1 };

test('fmt', () => {
  assert.equal(fmt(12651), '12.651');
  assert.equal(fmt(65432, 2), '1:05.43');
  assert.equal(fmt(Infinity), 'DNF');
  assert.equal(solveStr({ t: 10000, pen: 2000 }), '12.000+');
});

test('ao5 trims best and worst', () => {
  assert.equal(ao(S(1, 2, 3, 4, 5), 5), 3000);
  assert.equal(ao(S(1, 2, 3), 5), null);
});

test('ao5 DNF rules', () => {
  const one = [...S(1, 2, 3, 4), dnf];
  assert.equal(ao(one, 5), 3000);
  const two = [...S(1, 2, 3), dnf, dnf];
  assert.equal(ao(two, 5), Infinity);
});

test('bestAo', () => {
  assert.equal(bestAo(S(9, 9, 9, 9, 9, 1, 1, 1, 1, 1), 5), 1000);
});

const inv = (s) => s.split(' ').reverse().map((m) => (m.endsWith("'") ? m[0] : m.endsWith('2') ? m : m + "'")).join(' ');
const solved = (n, st) => st.every((s) => s.nm.every((v, i) => v === solvedStickers(n).find((x) => x.c === s.c).nm[i]));

test('scramble then inverse restores 3x3', () => {
  const scr = "R U R' U' F2 D L' B2 U2 R2 F' D' L B R2 U";
  assert.equal(solved(3, applyScramble(3, scr)), false);
  assert.equal(solved(3, applyScramble(3, scr + ' ' + inv(scr))), true);
});

test('2x2 inverse restores', () => {
  const scr = "R U2 F' R2 U' F R";
  assert.equal(solved(2, applyScramble(2, scr + ' ' + inv(scr))), true);
});

test('U moves F top row onto L', () => {
  const st = applyScramble(3, 'U');
  const moved = st.filter((s) => s.c === 'F' && s.p[1] === 2);
  assert.equal(moved.length, 3);
  assert.ok(moved.every((s) => s.nm[0] === -1));
});

test('four quarter turns of every face is identity', () => {
  for (const f of 'URFDLB') assert.equal(solved(3, applyScramble(3, `${f} ${f} ${f} ${f}`)), true);
});

test('subOf uses trimmed average of last 10', async () => {
  const { subOf } = await import('../src/stats.js');
  assert.equal(subOf(S(11, 11, 11, 11, 11)), null);
  assert.equal(subOf(S(11.4, 11.4, 11.4, 11.4, 11.4, 11.4, 11.4, 11.4, 11.4, 11.4)), 12);
  assert.equal(subOf(S(12, 12, 12, 12, 12, 12, 12, 12, 12, 12)), 13);
  assert.equal(subOf([...S(11, 11, 11, 11, 11, 11, 11, 11, 11), dnf]), 12);
  assert.equal(subOf([...S(11, 11, 11, 11, 11, 11, 11, 11), dnf, dnf]), null);
});

test('cube net has 54 stickers and gaps between faces', async () => {
  const { cubeNet } = await import('../src/cube.js');
  const svg = cubeNet(3, 'R U');
  assert.equal((svg.match(/<rect/g) || []).length, 54);
  assert.match(svg, /viewBox="0 0 96 71\.63"/);
});

test('cross solver puts the four D edges home, and the D-layer edges are fully solved', async () => {
  const { solveCross } = await import('../src/cross.js');
  const { solvedStickers, turn } = await import('../src/cube.js');
  const scr = "R' F2 U B D2 L R2 U' F' D B2 L2 U2 R F D' L' B R2 U";
  const sol = solveCross(scr);
  assert.ok(sol.length > 0 && sol.length <= 8);
  const st = solvedStickers(3);
  for (const t of [...scr.split(' '), ...sol]) assert.ok(turn(st, 3, t));
  const home = new Set(['0,-2,2', '2,-2,0', '0,-2,-2', '-2,-2,0']);
  // every sticker on a D-layer edge must sit where its own colour belongs
  const faceColour = { '0,-1,0': 'D', '0,0,1': 'F', '1,0,0': 'R', '0,0,-1': 'B', '-1,0,0': 'L' };
  const edgeStickers = st.filter((s) => home.has(s.p.join()));
  assert.equal(edgeStickers.length, 8);
  for (const s of edgeStickers) assert.equal(faceColour[s.nm.join()], s.c);
});

test('cross solver works on every face, and neutral picks the shortest', async () => {
  const { solveCross, bestCross } = await import('../src/cross.js');
  const { solvedStickers, turn, FACES } = await import('../src/cube.js');
  const scr = "R' F2 U B D2 L R2 U' F' D B2 L2 U2 R F D' L' B R2 U";
  for (const f of 'UDFBRL') {
    const sol = solveCross(scr, f), a = FACES[f];
    const st = solvedStickers(3);
    for (const t of [...scr.split(' '), ...sol]) assert.ok(turn(st, 3, t));
    // the 4 edge pieces on face f must have their f-sticker on face f and the side sticker under the matching centre
    const edges = st.filter((s) => s.p.filter(Boolean).length === 2 && s.p[0] * a[0] + s.p[1] * a[1] + s.p[2] * a[2] === 2);
    assert.equal(edges.length, 8);
    for (const s of edges) {
      const face = Object.keys(FACES).find((k) => FACES[k].every((v, i) => v === s.nm[i]));
      const centre = st.find((c) => c.p.filter(Boolean).length === 1 && c.nm.join() === s.nm.join());
      assert.equal(s.c, centre.c, f + ' cross sticker on ' + face);
    }
  }
  const best = bestCross(scr, 'UDFBRL');
  for (const f of 'UDFBRL') assert.ok(best.moves.length <= solveCross(scr, f).length);
});

test('cross solver rejects scrambles it cannot read and handles solved cross', async () => {
  const { solveCross } = await import('../src/cross.js');
  assert.equal(solveCross('R Uw F'), null);
  assert.deepEqual(solveCross('U U2 U'), []);
});

test('undoing a scramble with invert() restores the cube, isSolved tells', async () => {
  const { invert, isSolved, applyScramble, turn } = await import('../src/cube.js');
  assert.deepEqual(["R", "U'", 'F2'].map(invert), ["R'", 'U', 'F2']);
  for (const n of [2, 3]) {
    const scr = n === 2 ? "R U2 F' R2 U' F R".split(' ') : "R' F2 U B D2 L R2 U'".split(' ');
    const st = applyScramble(n, scr.join(' '));
    assert.equal(isSolved(st), false);
    [...scr].reverse().map(invert).forEach((t) => turn(st, n, t));
    assert.equal(isSolved(st), true);
  }
});

test('level scrambles, bottom-face hint and cross+2 are correct', async () => {
  const { levelScramble, solveCross, onBottom } = await import('../src/cross.js');
  const { solveXCross } = await import('../src/xcross.js');
  const { turn } = await import('../src/cube.js');
  const base = "R' F2 U B D2 L R2 U' F' D B2 L2 U2 R F D' L' B R2 U".split(' ');
  // number of solved non-centre pieces in the white layer and middle edges
  const solvedPieces = (moves) => {
    const st = solvedStickers(3), start = st.map((s) => s.p.join() + s.nm.join());
    moves.forEach((t) => turn(st, 3, t));
    const ok = {};
    st.forEach((s, i) => { const k = start[i].split(/(?<=^-?\d,-?\d,-?\d)/)[0]; ok[k] = (ok[k] ?? true) && s.p.join() + s.nm.join() === start[i]; });
    return ok;
  };
  for (let l = 1; l <= 8; l++) assert.equal(solveCross(levelScramble(l, base).join(' '), 'U').length, l);
  const scr = levelScramble(4, base), sol = solveXCross(scr, 2), ok = solvedPieces([...scr, ...sol]);
  for (const k of ['2,2,0', '-2,2,0', '0,2,2', '0,2,-2']) assert.ok(ok[k]);
  assert.ok(['2,2,2', '-2,2,2', '-2,2,-2', '2,2,-2'].filter((k) => ok[k] && ok[k.replace(',2,', ',0,')]).length >= 2);
  assert.equal(onBottom('U', ['U', 'R'])[0], 'z2');
  assert.deepEqual(onBottom('U', ['U', 'R']).slice(1), ['D', 'L']);
});

test('CFOP solves random scrambles and the OLL/PLL tables are complete', async () => {
  const { solveCFOP, OLL, PLL, AUF } = await import('../src/cfop.js');
  const { solvedStickers, turn, invert, isSolved } = await import('../src/cube.js');
  const after = (tokens) => { const st = solvedStickers(3); tokens.filter(Boolean).forEach((t) => turn(st, 3, t)); return st; };
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 60; i++) {
    const scr = Array.from({ length: 22 }, () => 'URFDLB'[rnd(6)] + ['', '2', "'"][rnd(3)]);
    const stages = solveCFOP(scr.join(' '), i % 2 ? 'UDFBRL' : 'U');
    assert.ok(stages, scr.join(' '));
    assert.ok(isSolved(after([...scr, ...stages.flatMap((g) => g.moves)])), scr.join(' '));
  }
  const lower = (st, ref) => st.every((s, i) => ref[i].p[1] > 0 || s.p.join() + s.nm === ref[i].p.join() + ref[i].nm);
  const ref = solvedStickers(3), oll = new Set(), pll = new Set();
  const inverse = (alg) => alg.split(' ').filter(Boolean).reverse().map(invert);
  for (const [j, alg] of ['', ...OLL].entries()) for (const a of AUF) {
    const st = after(inverse(`${a} ${alg}`));
    assert.ok(lower(st, ref), `OLL ${j} breaks F2L`);
    oll.add(st.map((s, i) => (ref[i].p[1] === 2 && ref[i].nm[1] === 1 ? s.p.join() + s.nm : '')).filter(Boolean).sort().join());
  }
  for (const [j, alg] of ['', ...PLL].entries()) for (const a of AUF) for (const b of AUF) {
    const st = after(inverse(`${a} ${alg} ${b}`));
    assert.ok(lower(st, ref) && st.every((s, i) => !(ref[i].p[1] === 2 && ref[i].nm[1] === 1) || s.nm[1] === 1), `PLL ${j} is wrong`);
    pll.add(st.map((s) => s.p.join() + s.nm).join(';'));
  }
  assert.equal(oll.size, 216);
  assert.equal(pll.size, 288);
});

test('algorithm suggestions exist for both hands', async () => {
  const { suggest, TABLE } = await import('../src/algs.js');
  for (const set of ['OLL', 'PLL']) TABLE[set].forEach((_, i) => {
    for (const h of ['R', 'L']) assert.ok(suggest(set, i, h).length, `${set} ${i + 1} ${h}`);
  });
});

test('every stored algorithm solves its case', async () => {
  const { suggest, TABLE, F2L } = await import('../src/algs.js');
  const { default: DB } = await import('../src/algdata.js');
  for (const set of ['F2L', 'OLL', 'PLL']) (set === 'F2L' ? F2L : TABLE[set]).forEach((_, i) => {
    assert.ok(DB[set][i].length);
    assert.equal(suggest(set, i, 'R').length, DB[set][i].length, `${set} ${i + 1}`);
    if (set !== 'F2L') assert.equal(suggest(set, i, 'L').length, DB[set][DB.mirror[set][i]].length, `${set} ${i + 1} left`);
  });
});

test('F2L table: 41 distinct cases that only touch the front-right slot', async () => {
  const { F2L, run, reverse } = await import('../src/algs.js');
  const { solvedStickers } = await import('../src/cube.js');
  const ref = solvedStickers(3), key = (s) => `${s.p}/${s.nm}`;
  const pair = ref.map((s, i) => (s.p[0] === 2 && s.p[2] === 2 && s.p[1] < 2 ? i : -1)).filter((i) => i >= 0);
  const seen = new Set();
  F2L.forEach((alg, n) => {
    const st = run(ref, reverse(alg));
    ref.forEach((r, i) => { if (r.p[1] < 2 && !pair.includes(i)) assert.equal(key(st[i]), key(r), `F2L ${n + 1} disturbs a slot`); });
    const c = ['', 'U', 'U2', "U'"].map((u) => { const t = run(st, u ? [u] : []); return pair.map((i) => key(t[i])).join(); }).sort()[0];
    assert.ok(!seen.has(c) && c !== pair.map((i) => key(ref[i])).join(), `F2L ${n + 1} repeats or is solved`);
    seen.add(c);
  });
  assert.equal(seen.size, 41);
});
