// Cross trainer tab: white cross levels 1-8, optional +1..+4 pairs, interactive 3D cube.
import { levelScramble, solveCross, onBottom } from './cross.js';
import { createPlayer } from './viewer.js';
import { take } from './scramble.js';
import { D, EVENTS, save } from './store.js';

export function createTrainer(el, { menu, chevron, changed }) {
  el.innerHTML = `<div class="ct-l">
      <button class="ct-lv" aria-haspopup="listbox"></button>
      <div class="ct-scr"><div class="ct-mv">…</div><span class="note">White cross, white on top, green front</span></div>
      <div class="ct-row"><button class="btn primary" data-c="new">Randomize</button><button class="btn" data-c="hint">Hint</button></div>
      <div class="ct-row ct-ext" role="group" aria-label="Extend">${['Cross', '+1', '+2', '+3', '+4'].map((l, i) => `<button class="btn" data-x="${i}">${l}</button>`).join('')}</div>
      <button class="ct-time" aria-label="Start or stop timer">0.00</button>
    </div><div class="ct-r"></div>`;
  const $ = (s) => el.querySelector(s);
  let scr = null, hint = false, player = null, worker = null, job = 0, raf = 0, t0 = 0;
  const level = () => D.settings.level || 1, ext = () => D.settings.extend || 0;
  const label = (l) => `Level ${l}: ${l} move${l > 1 ? 's' : ''}`;

  function draw(sol, head = '') {
    player?.destroy();
    player = createPlayer($('.ct-r'), {
      n: 3, base: scr, head, dim: !!sol && !ext(), face: 'U', look: sol ? 'D' : 'U',
      steps: (sol || []).map((tok) => ({ tok, kind: 'sol' })),
    });
  }
  function stopWorker() { job++; worker?.terminate(); worker = null; }
  function render() {
    stopWorker();
    $('.ct-lv').innerHTML = `<span>${label(level())}</span>${chevron}`;
    el.querySelectorAll('[data-x]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.x === ext()));
    $('[data-c="hint"]').setAttribute('aria-pressed', hint);
    changed();
    if (!scr) return;
    $('.ct-mv').textContent = scr.join(' ');
    if (!hint) return draw(null);
    const show = (moves) => {
      if (!moves) return draw(null, 'No solution found');
      const sol = onBottom('U', moves);
      draw(sol, `${ext() ? `Cross +${ext()}` : 'Cross'}: ${moves.length} moves`);
      changed();
    };
    if (!ext()) return show(solveCross(scr.join(' '), 'U'));
    draw(null, 'Solving…');
    const my = job;
    worker = new Worker(new URL('./xworker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { if (my === job) show(e.data); };
    worker.postMessage([scr, ext()]);
  }
  function stopTimer() { cancelAnimationFrame(raf); t0 = 0; }
  async function randomize() {
    stopTimer(); stopWorker(); hint = false; scr = null;
    player?.destroy(); player = null;
    $('.ct-mv').textContent = 'Generating scramble…'; $('.ct-time').textContent = '0.00';
    const my = job, lv = level();
    const r = await take(EVENTS[0]);
    if (my !== job) return;
    scr = levelScramble(lv, r.text.split(/\s+/));
    render();
  }
  $('.ct-lv').onclick = (e) => menu(e.currentTarget, [1, 2, 3, 4, 5, 6, 7, 8].map((l) => [l, label(l)]), level(), (v) => { D.settings.level = v; save(); render(); randomize(); });
  el.querySelector('.ct-l').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c === 'new') randomize();
    else if (b.dataset.c === 'hint') { hint = !hint; render(); }
    else if (b.dataset.x) { D.settings.extend = +b.dataset.x; save(); render(); }
    else if (b.classList.contains('ct-time')) {
      if (t0) return stopTimer();
      t0 = performance.now();
      const loop = () => { b.textContent = ((performance.now() - t0) / 1000).toFixed(2); raf = requestAnimationFrame(loop); };
      loop();
    }
  });
  return { show() { if (scr) render(); else randomize(); }, hide() { stopTimer(); } };
}
