// Interactive 3D cube on a transparent canvas: drag to orbit, double-tap to reset, animated face turns.
// State is the sticker list from cube.js ({p, nm, c, hl}); this file only draws it.
import { COLORS, FACES, TURN_RE, ROT } from './cube.js';

const BODY = '#0d1118';
const AXES = Object.values(FACES);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// right-hand rotation matrix about unit axis a
function rot(a, t) {
  const c = Math.cos(t), s = Math.sin(t), k = 1 - c, [x, y, z] = a;
  return [
    [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
  ];
}
const mul = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

/** returns { set(stickers), turn(stickers, tok, ms), destroy() } */
export function createCube3D(host, { n, dim = false, pitch = 0.5, yaw = -0.52 }) {
  const DEF = { yaw, pitch };
  const cv = document.createElement('canvas');
  cv.className = 'cube3d';
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Interactive 3D cube, drag to rotate');
  host.appendChild(cv);
  const g = cv.getContext('2d');

  const m = n - 1;
  const coords = Array.from({ length: n }, (_, i) => -m + 2 * i);
  const cubies = [];
  for (const x of coords) for (const y of coords) for (const z of coords) cubies.push([x, y, z]);

  let view = { ...DEF }, st = [], anim = null, raf = 0, W = 0, H = 0, dpr = 1;

  const size = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    W = host.clientWidth; H = host.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    draw();
  };

  function frame() {
    raf = 0;
    if (!host.isConnected) return;
    if (anim) {
      anim.p = Math.min(1, (performance.now() - anim.t0) / anim.ms);
      if (anim.p >= 1) { st = anim.end; anim = null; }
    }
    draw();
    if (anim) raf = requestAnimationFrame(frame);
  }
  const draw0 = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function draw() {
    if (!W || !H) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    const D = n * 11, R = n * Math.SQRT2 * 1.22;
    const sc = (0.5 * Math.min(W, H) * (D - R)) / (R * D);
    const cyw = Math.cos(view.yaw), syw = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const V = (v) => {
      const x = v[0] * cyw + v[2] * syw, z = -v[0] * syw + v[2] * cyw;
      return [x, v[1] * cp - z * sp, v[1] * sp + z * cp];
    };
    // layer being turned right now, as a rotation
    let L = null;
    if (anim) L = { a: anim.a, all: anim.all, R: rot(anim.a, anim.ang * ease(anim.p)) };
    const inLayer = (p) => L && (L.all || dot(p, L.a) === m);
    const place = (p) => (inLayer(p) ? mul(L.R, p) : p);
    const spin = (p, v) => (inLayer(p) ? mul(L.R, v) : v);
    const cam = [0, 0, D];
    const proj = (v) => { const f = D / (D - v[2]); return [W / 2 + v[0] * f * sc, H / 2 - v[1] * f * sc]; };

    const quads = [];
    const add = (p, nm, half, color, alpha, bias) => {
      const c0 = place(p), n0 = spin(p, nm);
      const ctr = V([c0[0] + n0[0], c0[1] + n0[1], c0[2] + n0[2]]);
      const nv = V(n0);
      const to = [cam[0] - ctr[0], cam[1] - ctr[1], cam[2] - ctr[2]];
      if (dot(nv, to) <= 0) return;
      const u = AXES.find((q) => dot(q, nm) === 0), w = [nm[1] * u[2] - nm[2] * u[1], nm[2] * u[0] - nm[0] * u[2], nm[0] * u[1] - nm[1] * u[0]];
      const pts = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => {
        const q = [p[0] + nm[0] + (u[0] * a + w[0] * b) * half, p[1] + nm[1] + (u[1] * a + w[1] * b) * half, p[2] + nm[2] + (u[2] * a + w[2] * b) * half];
        return proj(V(place2(p, q)));
      });
      quads.push({ pts, color, alpha, d: Math.hypot(to[0], to[1], to[2]) - bias });
    };
    // rotate a point that belongs to a cubie at p (about the layer axis)
    const place2 = (p, q) => (inLayer(p) ? mul(L.R, q) : q);

    for (const c of cubies) for (const nm of AXES) add(c, nm, 1, BODY, 1, 0);
    const key = Math.max(1.5, sc * 0.22); // outline: same screen width at every angle
    for (const s of st) add(s.p, s.nm, 0.97, COLORS[s.c], dim && !s.hl ? 0.2 : 1, 0.05);

    quads.sort((a, b) => b.d - a.d);
    g.lineJoin = 'round';
    for (const q of quads) {
      g.globalAlpha = q.alpha;
      g.fillStyle = g.strokeStyle = q.color;
      g.beginPath();
      q.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath(); g.fill();
      if (q.color !== BODY) { g.globalAlpha = 1; g.strokeStyle = BODY; g.lineWidth = key; g.stroke(); }
    }
    g.globalAlpha = 1;
  }

  // orbit
  let drag = null;
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    view.yaw += (e.clientX - drag.x) * 0.012;
    view.pitch = Math.max(-1.45, Math.min(1.45, view.pitch + (e.clientY - drag.y) * 0.012));
    drag = { x: e.clientX, y: e.clientY };
    draw();
  });
  const up = () => { drag = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', () => { view = { ...DEF }; draw(); });

  const ro = new ResizeObserver(size);
  ro.observe(host);
  size();

  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    set(next) { anim = null; st = next; draw(); },
    // animate `tok` starting from stickers `from`; ends on the turned state
    turn(from, tok, ms = 340) {
      const t = TURN_RE.exec(tok);
      if (!t || reduce()) return this.set(from);
      const turns = t[2] === '2' ? 2 : t[2] === "'" ? -1 : 1;
      const all = !!ROT[t[1]], a = FACES[ROT[t[1]] || t[1]];
      const end = from.map((s) => ({ ...s, p: [...s.p], nm: [...s.nm] }));
      const R = rot(a, -turns * Math.PI / 2);
      for (const s of end) if (all || dot(s.p, a) === m) { s.p = mul(R, s.p).map(Math.round); s.nm = mul(R, s.nm).map(Math.round); }
      st = from;
      anim = { a, all, ang: -turns * Math.PI / 2, p: 0, t0: performance.now(), ms: turns === 2 ? ms * 1.35 : ms, end };
      draw0();
    },
    destroy() { ro.disconnect(); cancelAnimationFrame(raf); cv.remove(); },
  };
}
