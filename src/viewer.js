// Step-through cube player: interactive 3D cube + move chips + transport controls. Used by cross hint and scramble analysis.
import { createElement, SkipBack, ChevronLeft, ChevronRight, Play, Pause } from 'lucide';
import { solvedStickers, turn, invert, FACES } from './cube.js';
import { createCube3D } from './cube3d.js';

// the 4 edges + centre touching a face (corners have three non-zero coordinates)
const crossPos = (f) => {
  const a = FACES[f], out = new Set();
  for (const x of [-2, 0, 2]) for (const y of [-2, 0, 2]) for (const z of [-2, 0, 2]) {
    if (x * a[0] + y * a[1] + z * a[2] === 2 && [x, y, z].filter(Boolean).length <= 2) out.add([x, y, z].join());
  }
  return out;
};
// camera that looks at the face being solved
const VIEW = { FL: { pitch: 0.5, yaw: 0.52 }, D: { pitch: -0.5 }, U: { pitch: 0.5 }, F: { pitch: 0.3 }, R: { pitch: 0.3 }, B: { pitch: 0.3, yaw: -0.52 + Math.PI }, L: { pitch: 0.3, yaw: -0.52 + Math.PI } };
const ic = (node) => {
  const el = createElement(node);
  el.setAttribute('width', 16); el.setAttribute('height', 16); el.setAttribute('stroke-width', '1.5');
  return el.outerHTML;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * opts: n, base (tokens applied silently first), steps ([{tok, kind: 'scr'|'sol'}]),
 *       dim (true: fade everything except the D cross pieces), head (small title above the moves)
 * returns { set(steps, keep), destroy() }
 */
export function createPlayer(host, { n, base = [], steps = [], dim = false, head = '', face = 'D', look, extra = '' }) {
  host.innerHTML = `<div class="pl">
    <div class="pl-net"></div>
    <div class="pl-side">
      ${head ? `<div class="pl-head">${esc(head)}</div>` : ''}${extra}
      <div class="pl-seq" role="list"></div>
      <div class="pl-ctl">
        <button class="ibtn sm" data-a="reset" aria-label="Reset">${ic(SkipBack)}</button>
        <button class="ibtn sm" data-a="prev" aria-label="Previous move">${ic(ChevronLeft)}</button>
        <button class="ibtn sm" data-a="play" aria-label="Play">${ic(Play)}</button>
        <button class="ibtn sm" data-a="next" aria-label="Next move">${ic(ChevronRight)}</button>
        <span class="pl-info"></span>
        <span class="pl-pos"></span>
      </div>
    </div></div>`;
  const seq = host.querySelector('.pl-seq'), pos = host.querySelector('.pl-pos'), playBtn = host.querySelector('[data-a="play"]');
  const cross = dim ? crossPos(face) : null;
  const cube = createCube3D(host.querySelector('.pl-net'), { n, dim, ...(look || dim ? VIEW[look || face] : { pitch: 0.5 }) });

  let k = 0, timer = 0, list = steps;
  const stateAt = (i) => {
    const st = solvedStickers(n);
    if (dim) for (const s of st) s.hl = cross.has(s.p.join());
    base.forEach((t) => turn(st, n, t));
    for (let j = 0; j < i; j++) turn(st, n, list[j].tok);
    return st;
  };
  const stop = () => { clearInterval(timer); timer = 0; playBtn.innerHTML = ic(Play); playBtn.setAttribute('aria-label', 'Play'); };
  function ui() {
    if (k >= list.length && timer) stop();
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
  // move to step i; single steps animate the turn, jumps snap
  function go(i, animate = false) {
    const from = k;
    k = i;
    if (animate && Math.abs(i - from) === 1) cube.turn(stateAt(from), i > from ? list[from].tok : invert(list[i].tok));
    else cube.set(stateAt(i));
    ui();
  }
  function set(next, keep = false) {
    stop(); list = next;
    seq.innerHTML = list.map((s, i) => `${s.label ? `<span class="pl-stage">${esc(s.label)}</span>` : ''}<button class="mvc ${s.kind}" data-i="${i}" role="listitem">${esc(s.tok)}</button>`).join('')
      || '<span class="note">No moves</span>';
    go(keep ? Math.min(k, list.length) : 0);
  }
  host.firstElementChild.addEventListener('click', (e) => {
    const c = e.target.closest('.mvc');
    if (c) { stop(); return go(+c.dataset.i + 1); }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'reset') { stop(); go(0); }
    else if (a === 'prev') { stop(); go(Math.max(0, k - 1), true); }
    else if (a === 'next') { stop(); go(Math.min(list.length, k + 1), true); }
    else if (timer) { stop(); ui(); }
    else {
      if (k >= list.length) go(0);
      playBtn.innerHTML = ic(Pause); playBtn.setAttribute('aria-label', 'Pause');
      go(k + 1, true);
      timer = setInterval(() => {
        if (!host.isConnected) return stop();
        go(k + 1, true);
      }, 520);
    }
  });
  set(steps);
  return { set, destroy() { stop(); cube.destroy(); } };
}
