// Utility views: metronome and algorithms. Reuses the trainer's layout classes.
import { TABLE, suggest, setupOf, F2L, PLL_NAMES, mirror } from './algs.js';
import { createPlayer } from './viewer.js';
import { D, save } from './store.js';

const btn = (attr, label, on) => `<button class="btn" ${attr}${on === undefined ? '' : ` aria-pressed="${on}"`}>${label}</button>`;

export function createMetronome(el, { changed }) {
  let ctx = null, timer = 0, next = 0, taps = [];
  const bpm = () => D.settings.bpm || 120;
  el.innerHTML = `<div class="mt"><div class="ct-scr mt-n" aria-live="polite"></div>
    <div class="ct-row ct-ext">${[-5, -1, 1, 5].map((n) => btn(`data-d="${n}"`, n > 0 ? `+${n}` : n)).join('')}</div>
    <div class="ct-row ct-ext">${btn('data-go', 'Start')}${btn('data-tap', 'Tap tempo')}</div></div>`;
  const $ = (s) => el.querySelector(s);
  const draw = () => { $('.mt-n').innerHTML = `<b>${bpm()}</b> BPM · ${(bpm() / 60).toFixed(2)} TPS`; };
  const set = (v) => { D.settings.bpm = Math.max(30, Math.min(300, v)); save(); draw(); };
  const stop = () => { clearInterval(timer); timer = 0; ctx?.close(); ctx = null; $('[data-go]').textContent = 'Start'; };
  // schedule clicks slightly ahead on the audio clock so the tempo doesn't drift
  const tick = () => {
    for (next = Math.max(next, ctx.currentTime); next < ctx.currentTime + 0.12; next += 60 / bpm()) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 1200;
      g.gain.setValueAtTime(0.5, next);
      g.gain.exponentialRampToValueAtTime(0.001, next + 0.05);
      o.connect(g).connect(ctx.destination);
      o.start(next); o.stop(next + 0.06);
    }
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) set(bpm() + +b.dataset.d);
    else if ('tap' in b.dataset) {
      const now = performance.now();
      taps = now - taps.at(-1) < 2000 ? [...taps.slice(-4), now] : [now];
      if (taps.length > 1) set(Math.round(60000 * (taps.length - 1) / (now - taps[0])));
    } else if (timer) stop();
    else { ctx = new AudioContext(); next = 0; tick(); timer = setInterval(tick, 25); b.textContent = 'Stop'; }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return { stop, show() { draw(); changed(); } };
}

export function createAlgs(el, { changed }) {
  let set = 'F2L', i = 0, pick = 0, side = 'R', player = null;
  el.innerHTML = '<div class="ct-l al-cases"></div><div class="ct-l al-list"></div><div class="ct-r"></div>';
  const $ = (s) => el.querySelector(s);
  const name = (n) => (set === 'PLL' ? PLL_NAMES[n] : n + 1);
  function render() {
    const count = set === 'F2L' ? F2L.length : TABLE[set].length;
    const D_hand = (D.settings.hand ||= {});
    const hand = D_hand[set + i];
    const f = set === 'F2L', left = f && side === 'L';
    let setup = setupOf(set, i), list = f ? suggest(set, i, 'R') : [];
    if (left) { list = list.map(mirror); setup = mirror(setup); }
    else if (!f && hand) list = suggest(set, i, hand);
    const choice = (key, on) => `<div class="ct-row ct-ext">${btn(`data-${key}="R"`, f ? 'Right slot' : 'Right hand', on === 'R')}${btn(`data-${key}="L"`, f ? 'Left slot' : 'Left hand', on === 'L')}</div>`;
    const body = f ? choice('k', side) : `<div class="ct-scr">Which hand for ${set} ${name(i)}?</div>${choice('h', hand)}`;
    $('.al-cases').innerHTML = `<div class="ct-row ct-ext">${['F2L', 'OLL', 'PLL'].map((s) => btn(`data-s="${s}"`, s, s === set)).join('')}</div>
      <div class="ct-row ct-ext al-grid">${Array.from({ length: count }, (_, n) => btn(`data-i="${n}"`, name(n), n === i)).join('')}</div>`;
    $('.al-list').innerHTML = `${body}
      ${list.map((a, n) => `<div class="ct-row ct-ext">${btn(`data-p="${n}" style="flex:1"`, `${a.filter((m) => !/^[xyz]/.test(m)).length} moves · ${a.join(' ')}`, n === pick)}</div>`).join('')}`;
    player?.destroy();
    player = createPlayer($('.ct-r'), {
      n: 3, base: ['z2', ...setup], face: 'U', look: left ? 'FL' : 'U',
      steps: (list[pick] || []).map((tok) => ({ tok, kind: 'sol' })),
    });
    changed();
  }
  el.addEventListener('click', (e) => {
    const d = e.target.closest('.ct-l button')?.dataset; if (!d) return;
    if (d.s) { set = d.s; i = pick = 0; }
    else if (d.i) { i = +d.i; pick = 0; }
    else if (d.h) { D.settings.hand[set + i] = d.h; save(); pick = 0; }
    else if (d.k) { side = d.k; pick = 0; }
    else if (d.p) pick = +d.p;
    const top = $('.al-cases').scrollTop, list = $('.al-list').scrollTop;
    render();
    if (!d.s) $('.al-cases').scrollTop = top;
    if (d.p) $('.al-list').scrollTop = list;
  });
  return { show: render };
}
