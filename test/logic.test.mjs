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

test('chart ticks are round values', async () => {
  const { ticks } = await import('../src/chart.js');
  assert.deepEqual(ticks(0, 600), { out: [0, 200, 400, 600], d: 1 });
  assert.deepEqual(ticks(9000, 15400), { out: [10000, 12500, 15000], d: 1 });
});
