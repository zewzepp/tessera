export const FACES = { U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] };
export const COLORS = { U: '#f4f4f5', D: '#f2c94c', F: '#3fb27f', B: '#3b82d6', R: '#e5484d', L: '#f08a3c' };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, v) => [a[1] * v[2] - a[2] * v[1], a[2] * v[0] - a[0] * v[2], a[0] * v[1] - a[1] * v[0]];
// 90 degrees clockwise seen from outside the face with outward axis a
export const cw = (a, v) => {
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

const MOVE = /^([URFDLB])(2|')?$/;
export const TURN_RE = /^([URFDLBxyzrludfbMES])(2|')?$/; // face, wide, slice turns + rotations
export const ROT = { x: 'R', y: 'U', z: 'F' };
// which face a letter turns with, and which layers it moves (d = sticker's height along that face)
export const AXIS = { ...ROT, M: 'L', E: 'D', S: 'F', r: 'R', l: 'L', u: 'U', d: 'D', f: 'F', b: 'B' };
export const layer = (ch, n) => (ROT[ch] ? () => true : 'MES'.includes(ch) ? (d) => d === 0
  : FACES[ch] ? (d) => d === n - 1 : (d) => d >= n - 3);
export const MOVE_RE = MOVE;
export const isMove = (tok) => MOVE.test(tok);
export const invert = (tok) => (tok.endsWith("'") ? tok[0] : tok.endsWith('2') ? tok : tok + "'");

// Every face shows a single colour (whole-cube orientation doesn't matter).
export function isSolved(st) {
  const seen = {};
  for (const s of st) {
    const f = Object.keys(FACES).find((k) => FACES[k].every((v, i) => v === s.nm[i]));
    if ((seen[f] ??= s.c) !== s.c) return false;
  }
  return true;
}

// Apply one face turn to a sticker list in place. Returns false for tokens it can't apply.
export function turn(st, n, tok) {
  const m = TURN_RE.exec(tok);
  if (!m) return false;
  const a = FACES[AXIS[m[1]] || m[1]], moving = layer(m[1], n);
  const turns = m[2] === '2' ? 2 : m[2] === "'" ? 3 : 1;
  for (const s of st) {
    if (!moving(dot(s.p, a))) continue;
    for (let i = 0; i < turns; i++) {
      s.p = cw(a, s.p);
      s.nm = cw(a, s.nm);
    }
  }
  return true;
}

export function applyScramble(n, text, st = solvedStickers(n)) {
  for (const tok of text.trim().split(/\s+/)) turn(st, n, tok);
  return st;
}

const faceOf = (nm) => Object.keys(FACES).find((k) => FACES[k].every((v, i) => v === nm[i]));

const GAP = 1.5;
export const netCell = (n) => (96 - 3 * GAP) / (4 * n);
export const netH = (n) => 3 * n * netCell(n) + 2 * GAP;
const ORIGIN = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };

// Net slot (face + position on the net) a sticker currently occupies.
export function slotOf(s, n) {
  const m = n - 1, cell = netCell(n);
  const f = faceOf(s.nm);
  const ix = (s.p[0] + m) / 2, iy = (s.p[1] + m) / 2, iz = (s.p[2] + m) / 2;
  const [col, row] = {
    U: [ix, iz], F: [ix, m - iy], R: [m - iz, m - iy], B: [m - ix, m - iy], L: [iz, m - iy], D: [ix, m - iz],
  }[f];
  return {
    f, key: `${f}${col}${row}`,
    x: (ORIGIN[f][0] * n + col) * cell + ORIGIN[f][0] * GAP,
    y: (ORIGIN[f][1] * n + row) * cell + ORIGIN[f][1] * GAP,
  };
}

export function cubeNet(n, text) {
  const cell = netCell(n);
  let rects = '';
  for (const s of applyScramble(n, text)) {
    const { x, y } = slotOf(s, n);
    rects += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell - 0.8).toFixed(2)}" height="${(cell - 0.8).toFixed(2)}" rx="1" fill="${COLORS[s.c]}"/>`;
  }
  return `<svg viewBox="0 0 96 ${netH(n).toFixed(2)}" width="96" height="${netH(n).toFixed(0)}" role="img" aria-label="Scrambled cube">${rects}</svg>`;
}
