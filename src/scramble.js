// Random-state WCA scrambles from cubing.js (same generator family csTimer uses).
// Falls back to a local random-move scramble only if the generator can't load.
const cache = {};

const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

function local(n) {
  const faces = n === 2 ? ['R', 'U', 'F'] : ['U', 'D', 'L', 'R', 'F', 'B'];
  const opp = { U: 'D', D: 'U', L: 'R', R: 'L', F: 'B', B: 'F' };
  const len = { 2: 9, 3: 20, 4: 40, 5: 60, 6: 80, 7: 100 }[n];
  const out = [];
  let last = null, last2 = null;
  while (out.length < len) {
    const f = faces[(Math.random() * faces.length) | 0];
    if (f === last || (last2 === f && opp[f] === last)) continue;
    last2 = last;
    last = f;
    const w = n >= 4 && Math.random() < 0.5 ? 'w' : '';
    out.push(f + w + ['', "'", '2'][(Math.random() * 3) | 0]);
  }
  return out.join(' ');
}

async function gen(ev) {
  try {
    const mod = await withTimeout(import('cubing/scramble'), 15000);
    const alg = await withTimeout(mod.randomScrambleForEvent(ev.cubing), 20000);
    return { text: alg.toString(), official: true };
  } catch (e) {
    console.warn('scramble generator failed', e);
    return { text: ev.n ? local(ev.n) : 'Scramble unavailable offline', official: false };
  }
}

export function take(ev) {
  const p = cache[ev.id] || gen(ev);
  cache[ev.id] = null;
  p.then(() => { if (!cache[ev.id]) cache[ev.id] = gen(ev); });
  return p;
}
