const FACES = { U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] };
export const COLORS = { U: '#f4f4f5', D: '#f2c94c', F: '#3fb27f', B: '#3b82d6', R: '#e5484d', L: '#f08a3c' };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, v) => [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]];
// 90 degrees clockwise seen from outside the face with outward axis a
const cw = (a, v) => {
  const c = cross(a, v);
  const k = dot(a, v);
  return [-c[0] + a[0] * k, -c[1] + a[1] * k, -c[2] + a[2] * k];
};

export function solvedStickers(n) {
  const coords = Array.from({ length: n }, (_, i) => -(n - 1) + 2 * i);
  const out = [];
  for (const x of coords) for (const y of coords) for (const z of coords) {
    for (const f in FACES) {
      if (dot([x, y, z], FACES[f]) === n - 1) out.push({ p: [x, y, z], nm: [...FACES[f]], c: f });
    }
  }
  return out;
}

export function applyScramble(n, text) {
  const st = solvedStickers(n);
  for (const tok of text.trim().split(/\s+/)) {
    const m = /^([URFDLB])(2|')?$/.exec(tok);
    if (!m) continue;
    const a = FACES[m[1]];
    const turns = m[2] === '2' ? 2 : m[2] === "'" ? 3 : 1;
    for (const s of st) {
      if (dot(s.p, a) !== n - 1) continue;
      for (let i = 0; i < turns; i++) {
        s.p = cw(a, s.p);
        s.nm = cw(a, s.nm);
      }
    }
  }
  return st;
}

const faceOf = (nm) => Object.keys(FACES).find((k) => FACES[k].every((v, i) => v === nm[i]));

export function cubeNet(n, text) {
  const st = applyScramble(n, text);
  const m = n - 1, gap = 1.5;
  const cell = (96 - 3 * gap) / (4 * n);
  const origin = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
  let rects = '';
  for (const s of st) {
    const f = faceOf(s.nm);
    const ix = (s.p[0] + m) / 2, iy = (s.p[1] + m) / 2, iz = (s.p[2] + m) / 2;
    const [col, row] = {
      U: [ix, iz], F: [ix, m - iy], R: [m - iz, m - iy], B: [m - ix, m - iy], L: [iz, m - iy], D: [ix, m - iz],
    }[f];
    const x = (origin[f][0] * n + col) * cell + origin[f][0] * gap, y = (origin[f][1] * n + row) * cell + origin[f][1] * gap;
    rects += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell - 0.8).toFixed(2)}" height="${(cell - 0.8).toFixed(2)}" rx="1" fill="${COLORS[s.c]}"/>`;
  }
  const h = 3 * n * cell + 2 * gap;
  return `<svg viewBox="0 0 96 ${h.toFixed(2)}" width="96" height="${h.toFixed(0)}" role="img" aria-label="Scrambled cube">${rects}</svg>`;
}
