import { val, fmt, ao } from './stats.js';

// about n readable gridlines at round values (ms); d = decimals for the labels
export function ticks(lo, hi, n = 3) {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p, out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-6; v += step) out.push(v);
  return { out, d: step % 1000 === 0 ? 0 : step % 100 === 0 ? 1 : step % 10 === 0 ? 2 : 3 };
}

export function drawChart(el, L, range, onRead, animate = false) {
  const W = el.clientWidth || 320, H = Math.max(48, el.clientHeight || 64), pr = 10, pt = 6, pb = 6;
  const start = Math.max(0, L.length - range), pts = [], nums = [];
  for (let i = start; i < L.length; i++) {
    const p = { i, v: val(L[i]), a: i >= 11 ? ao(L.slice(i - 11, i + 1), 12) : null };
    pts.push(p);
    if (Number.isFinite(p.v)) nums.push(p.v);
    if (Number.isFinite(p.a)) nums.push(p.a);
  }
  if (nums.length < 2) {
    el.innerHTML = '<div class="empty">Record a few solves to see progress</div>';
    return null;
  }
  nums.sort((x, y) => x - y);
  // one slow solve should not flatten everything else: cap the scale at 2.5x the median
  let lo = nums[0], hi = Math.min(nums[nums.length - 1], nums[nums.length >> 1] * 2.5);
  if (hi <= lo) hi = lo + 500;
  const pad = (hi - lo) * 0.12;
  lo = Math.max(0, lo - pad); hi += pad;
  const { out, d } = ticks(lo, hi);
  const labels = out.map((v) => fmt(v, d));
  const pl = Math.max(...labels.map((l) => l.length)) * 6.6 + 10, n = pts.length;
  const X = (k) => pl + (k / Math.max(1, n - 1)) * (W - pl - pr);
  const Y = (v) => pt + (1 - (Math.min(v, hi) - lo) / (hi - lo)) * (H - pt - pb);

  const grid = out.map((v, k) => `<line x1="${pl}" x2="${W - pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl"/><text x="${pl - 6}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end" class="gt">${labels[k]}</text>`).join('');
  let dots = '', thin = '', line = '', best = null;
  pts.forEach((p, k) => {
    if (Number.isFinite(p.v)) {
      const x = X(k).toFixed(1), y = Y(p.v).toFixed(1);
      dots += `<circle cx="${x}" cy="${y}" r="2.2" class="gd"/>`;
      thin += `${thin ? 'L' : 'M'}${x} ${y}`;
      if (!best || p.v < best.v) best = { ...p, k };
    }
    if (Number.isFinite(p.a)) line += `${line ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(p.a).toFixed(1)}`;
  });
  const marker = `<circle cx="${X(best.k).toFixed(1)}" cy="${Y(best.v).toFixed(1)}" r="4.5" class="gb"/>`;

  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="chart${animate ? ' anim' : ''}" role="img" aria-label="Solve times and Ao12">
    ${grid}<path d="${thin}" class="gs"/>${dots}<path d="${line}" pathLength="1" class="ga"/>${marker}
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
  return best.v;
}
