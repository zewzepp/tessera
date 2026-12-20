export const val = (s) => (s.pen === -1 ? Infinity : s.t + (s.pen || 0));

export function fmt(ms, d = 3) {
  if (ms == null) return '–';
  if (ms === Infinity) return 'DNF';
  const q = 10 ** (3 - d);
  ms = Math.floor(ms / q) * q;
  const m = Math.floor(ms / 60000);
  const s = ((ms % 60000) / 1000).toFixed(d);
  return m ? `${m}:${s.padStart(d ? 3 + d : 2, '0')}` : s;
}

export const solveStr = (s, d = 3) => (s.pen === -1 ? 'DNF' : fmt(s.t + (s.pen || 0), d) + (s.pen > 0 ? '+' : ''));

function aoOf(a, n) {
  const sorted = [...a].sort((x, y) => x - y);
  const trim = Math.ceil(n * 0.05);
  const mid = sorted.slice(trim, n - trim);
  if (mid.some((x) => x === Infinity)) return Infinity;
  return mid.reduce((s, x) => s + x, 0) / mid.length;
}

export function ao(L, n) {
  if (L.length < n) return null;
  return aoOf(L.slice(-n).map(val), n);
}

// Sub N from the trimmed average of the last 10 solves: 11.4 s -> Sub 12
export function subOf(L) {
  const a = ao(L, 10);
  return a == null || a === Infinity ? null : Math.floor(a / 1000) + 1;
}

export function bestAo(L, n) {
  if (L.length < n) return null;
  const v = L.map(val);
  let best = Infinity;
  let any = false;
  for (let i = n; i <= v.length; i++) {
    const a = aoOf(v.slice(i - n, i), n);
    any = true;
    if (a < best) best = a;
  }
  return any ? best : null;
}

export function summary(L) {
  const v = L.map(val);
  const ok = v.filter(Number.isFinite);
  const mean = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
  const dev = ok.length ? Math.sqrt(ok.reduce((a, b) => a + (b - mean) ** 2, 0) / ok.length) : null;
  let min = Infinity;
  for (const x of ok) if (x < min) min = x;
  const rows = [{ k: 'Single', cur: v.length ? v[v.length - 1] : null, best: v.length ? min : null }];
  for (const n of [5, 12, 50, 100]) rows.push({ k: 'Ao' + n, cur: ao(L, n), best: bestAo(L, n) });
  return { rows, mean, dev, count: L.length };
}
