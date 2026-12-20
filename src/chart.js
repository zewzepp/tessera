import { val, fmt, ao } from './stats.js';

const tick = (v) => fmt(Math.round(v / 100) * 100, 1);

export function drawChart(el, L, range, onRead, animate = false) {
  const W = el.clientWidth || 320, H = Math.max(56, el.clientHeight || 72), pl = 40, pr = 8, pt = 26, pb = 8;
  const start = Math.max(0, L.length - range);
  const pts = [];
  for (let i = start; i < L.length; i++) {
    pts.push({ i, v: val(L[i]), a: i >= 11 ? ao(L.slice(i - 11, i + 1), 12) : null });
  }
  const nums = [];
  for (const p of pts) {
    if (Number.isFinite(p.v)) nums.push(p.v);
    if (Number.isFinite(p.a)) nums.push(p.a);
  }
  if (nums.length < 2) {
    el.innerHTML = '<div class="empty">Record a few solves to see progress</div>';
    return;
  }
  let lo = Math.min(...nums), hi = Math.max(...nums);
  const pad = (hi - lo) * 0.08 || 500;
  lo -= pad; hi += pad;
  const n = pts.length;
  const X = (k) => pl + (k / Math.max(1, n - 1)) * (W - pl - pr);
  const Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);

  let grid = '';
  for (let k = 0; k < 3; k++) {
    const v = lo + ((hi - lo) * k) / 2;
    grid += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="${pl - 8}" y="${Y(v) + 4}" text-anchor="end" class="gt">${tick(v)}</text>`;
  }
  let dots = '', line = '', best = null;
  pts.forEach((p, k) => {
    if (Number.isFinite(p.v)) {
      dots += `<circle cx="${X(k).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="1.6" class="gd"/>`;
      if (!best || p.v < best.v) best = { ...p, k };
    }
    if (Number.isFinite(p.a)) line += `${line ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(p.a).toFixed(1)}`;
  });
  const bx = X(best.k), by = Y(best.v), left = bx > W - 90;
  const marker = `<circle cx="${bx}" cy="${by}" r="5" class="gb"/><text x="${left ? bx - 9 : bx + 9}" y="${by - 8}" text-anchor="${left ? 'end' : 'start'}" class="gt gtb">Best ${fmt(best.v)}</text>`;

  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="chart${animate ? ' anim' : ''}" role="img" aria-label="Solve times and Ao12">
    ${grid}${dots}<path d="${line}" pathLength="1" class="ga"/>${marker}
    <line id="cl" y1="${pt}" y2="${H - pb}" class="gl cl" style="display:none"/><circle id="cd" r="4" class="gc" style="display:none"/></svg>`;

  const svg = el.firstElementChild, cl = svg.querySelector('#cl'), cd = svg.querySelector('#cd');
  const at = (e) => {
    const r = svg.getBoundingClientRect();
    const k = Math.min(n - 1, Math.max(0, Math.round(((e.clientX - r.left - pl) / (W - pl - pr)) * (n - 1))));
    const p = pts[k];
    cl.setAttribute('x1', X(k)); cl.setAttribute('x2', X(k)); cl.style.display = '';
    if (Number.isFinite(p.v)) { cd.setAttribute('cx', X(k)); cd.setAttribute('cy', Y(p.v)); cd.style.display = ''; } else cd.style.display = 'none';
    onRead(p);
  };
  const off = () => { cl.style.display = 'none'; cd.style.display = 'none'; onRead(null); };
  svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); at(e); });
  svg.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') at(e); });
  svg.addEventListener('pointerup', off);
  svg.addEventListener('pointercancel', off);
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') off(); });
}
