// Step-through cube player: net + move chips + transport controls. Used by cross hint and scramble analysis.
import { createElement, SkipBack, ChevronLeft, ChevronRight, Play, Pause } from 'lucide';
import { COLORS, solvedStickers, turn, slotOf, netCell, netH } from './cube.js';

const CROSS_POS = new Set(['0,-2,2', '2,-2,0', '0,-2,-2', '-2,-2,0', '0,-2,0']);
const ic = (node) => {
  const el = createElement(node);
  el.setAttribute('width', 16); el.setAttribute('height', 16); el.setAttribute('stroke-width', '1.5');
  return el.outerHTML;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * opts: n, base (tokens applied silently first), steps ([{tok, kind: 'scr'|'sol'}]),
 *       dim (true: fade everything except the D cross pieces)
 * returns { set(steps), destroy() }
 */
export function createPlayer(host, { n, base = [], steps = [], dim = false }) {
  const cell = netCell(n);
  host.innerHTML = `<div class="pl">
    <div class="pl-net"></div>
    <div class="pl-side">
      <div class="pl-seq" role="list"></div>
      <div class="pl-ctl">
        <button class="ibtn sm" data-a="reset" aria-label="Reset">${ic(SkipBack)}</button>
        <button class="ibtn sm" data-a="prev" aria-label="Previous move">${ic(ChevronLeft)}</button>
        <button class="ibtn sm" data-a="play" aria-label="Play">${ic(Play)}</button>
        <button class="ibtn sm" data-a="next" aria-label="Next move">${ic(ChevronRight)}</button>
        <span class="pl-pos"></span>
      </div>
    </div></div>`;
  const netEl = host.querySelector('.pl-net'), seq = host.querySelector('.pl-seq'),
    pos = host.querySelector('.pl-pos'), playBtn = host.querySelector('[data-a="play"]');

  // one rect per net slot, so colours change in place and can fade
  const rects = new Map();
  let svg = `<svg viewBox="0 0 96 ${netH(n).toFixed(2)}" role="img" aria-label="Cube state">`;
  for (const s of solvedStickers(n)) {
    const { key, x, y } = slotOf(s, n);
    rects.set(key, null);
    svg += `<rect data-k="${key}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell - 0.8).toFixed(2)}" height="${(cell - 0.8).toFixed(2)}" rx="1"/>`;
  }
  netEl.innerHTML = svg + '</svg>';
  netEl.querySelectorAll('rect').forEach((r) => rects.set(r.dataset.k, r));

  let k = 0, timer = 0, list = steps;
  const stateAt = (i) => {
    const st = solvedStickers(n);
    if (dim) for (const s of st) s.hl = CROSS_POS.has(s.p.join());
    base.forEach((t) => turn(st, n, t));
    for (let j = 0; j < i; j++) turn(st, n, list[j].tok);
    return st;
  };
  const stop = () => { clearInterval(timer); timer = 0; playBtn.innerHTML = ic(Play); playBtn.setAttribute('aria-label', 'Play'); };
  function draw() {
    if (k >= list.length && timer) stop();
    for (const s of stateAt(k)) {
      const r = rects.get(slotOf(s, n).key);
      r.setAttribute('fill', COLORS[s.c]);
      r.style.opacity = dim && !s.hl ? 0.22 : 1;
    }
    seq.querySelectorAll('.mvc').forEach((c, i) => {
      c.classList.toggle('now', i === k - 1);
      c.classList.toggle('done', i < k - 1);
    });
    const cur = seq.querySelector('.now');
    if (cur) seq.scrollTo({ top: cur.offsetTop - seq.clientHeight / 2 + cur.offsetHeight / 2, behavior: 'smooth' });
    else seq.scrollTo({ top: 0, behavior: 'smooth' });
    pos.textContent = `${k}/${list.length}`;
    host.querySelector('[data-a="prev"]').disabled = host.querySelector('[data-a="reset"]').disabled = k === 0;
    host.querySelector('[data-a="next"]').disabled = playBtn.disabled = k >= list.length && !timer;
  }
  function set(next, keep = false) {
    stop(); list = next;
    k = keep ? Math.min(k, list.length) : 0;
    seq.innerHTML = list.map((s, i) => `<button class="mvc ${s.kind}" data-i="${i}" role="listitem">${esc(s.tok)}</button>`).join('')
      || '<span class="note">No moves</span>';
    draw();
  }
  host.addEventListener('click', (e) => {
    const c = e.target.closest('.mvc');
    if (c) { stop(); k = +c.dataset.i + 1; return draw(); }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'reset') { stop(); k = 0; }
    else if (a === 'prev') { stop(); k = Math.max(0, k - 1); }
    else if (a === 'next') { stop(); k = Math.min(list.length, k + 1); }
    else if (timer) stop();
    else {
      if (k >= list.length) k = 0;
      playBtn.innerHTML = ic(Pause); playBtn.setAttribute('aria-label', 'Pause');
      timer = setInterval(() => {
        if (!host.isConnected) return stop();
        k++; draw();
      }, 520);
    }
    draw();
  });
  set(steps);
  return { set, destroy: stop };
}
