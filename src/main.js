import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { createElement, Settings, Eye, EyeOff, RefreshCw, ChevronDown, Trash2, X, Plus, Lightbulb, Timer, History, Menu } from 'lucide';
import { D, EVENTS, save, saveNow, sess, event, ensureSession, newSession, kvSet, kvGet, kvDel } from './store.js';
import { val, fmt, solveStr, summary, ao, subOf } from './stats.js';
import { take, solveScramble } from './scramble.js';
import { COLORS, cubeNet, isMove, isSolved, applyScramble, turn } from './cube.js';
import { bestCross, onBottom } from './cross.js';
import { solveCFOP } from './cfop.js';
import { createPlayer } from './viewer.js';
import { sampler } from './tone.js';
import { createTrainer } from './trainer.js';
import { createMetronome, createAlgs } from './utility.js';

const $ = (s, r = document) => r.querySelector(s);
const ic = (node, size = 18) => {
  const el = createElement(node);
  el.setAttribute('width', size); el.setAttribute('height', size); el.setAttribute('stroke-width', '1.5');
  return el.outerHTML;
};
const retrig = (el, c) => {
  el.classList.remove(c); void el.offsetWidth; el.classList.add(c);
  el.addEventListener('animationend', () => el.classList.remove(c), { once: true });
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- shell ---------- */
$('#app').innerHTML = `
<div id="root" class="idle">
  <header class="top">
    <button class="ibtn panel" id="bSet" aria-label="Settings">${ic(Settings)}</button>
    <button class="sess panel" id="bSess" aria-label="Choose session"><span class="badge" id="evName"></span><span id="sessName" class="sname"></span>${ic(ChevronDown, 16)}</button>
    <nav class="tabs well" data-v="timer"><button id="tTimer" class="on" aria-label="Timer">${ic(Timer)}</button><button id="tSolves" aria-label="Solves">${ic(History)}</button><button id="tStats" aria-label="Stats"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M5 20v-8M12 20V4M19 20v-5"/></svg></button><button id="tCross" aria-label="Utility" aria-haspopup="listbox">${ic(Menu)}</button></nav>
  </header>
  <div id="vTimer" class="view">
    <section class="tools">
      <button class="ibtn panel" id="bInsp" aria-label="Toggle inspection" aria-pressed="false"></button>
      <button class="ibtn panel" id="bHint" aria-label="Cross hint" aria-expanded="false" aria-controls="hint">${ic(Lightbulb, 16)}</button>
      <div class="scr-mid well"><div id="scrText" class="scr-text"></div><span id="scrNote" class="note"></span></div>
      <button class="ibtn panel" id="bNew" aria-label="New scramble">${ic(RefreshCw, 16)}</button>
      <div id="hint" class="hint" aria-hidden="true"><div id="hintBody"></div></div>
    </section>
    <button id="net" class="dc-net panel" aria-label="Enlarge cube"></button>
    <div id="pad" class="pad"><div id="time" class="time">0.000</div><div id="holdbar" class="holdbar"></div><div id="sub" class="sub"></div></div>
    <section class="dock">
      <div class="dc dc-stats panel" id="cStats"></div>
      <div class="dc dc-avg panel" id="cAvg"></div>
    </section>
  </div>
  <div id="vSolves" class="view" hidden></div>
  <div id="vStats" class="view" hidden></div>
  <div id="vCross" class="view" hidden></div>
  <div id="vMetro" class="view" hidden></div>
  <div id="vAlg" class="view" hidden></div>
</div>
<div id="host"></div>
<div id="menu"></div>
<div id="zoom"></div>`;

const root = $('#root'), timeEl = $('#time'), subEl = $('#sub'), pad = $('#pad'), host = $('#host');
const S = { view: 'timer' };
const dec = () => D.settings.decimals;

/* ---------- sheets ---------- */
let closeT = 0;
function sheet(title, body, bind, kind = '') {
  clearTimeout(closeT); closeMenu();
  host.classList.remove('open');
  host.innerHTML = `<div class="scrim"></div><div class="sheet ${kind}" role="dialog" aria-label="${title}">
    ${kind.includes('bare') ? `<button class="ibtn sm sheet-x" id="sClose" aria-label="Close">${ic(X)}</button>` : `<div class="sheet-h"><h2>${title}</h2><button class="ibtn sm" id="sClose" aria-label="Close">${ic(X)}</button></div>`}
    <div class="sheet-b">${body}</div></div>`;
  $('.scrim', host).onclick = closeSheet;
  $('#sClose', host).onclick = closeSheet;
  void host.offsetWidth;
  requestAnimationFrame(() => host.classList.add('open'));
  if (bind) bind(host);
}
function closeSheet() {
  closeMenu();
  host.classList.remove('open');
  closeT = setTimeout(() => { host.innerHTML = ''; }, 220);
}
const sheetOpen = () => host.classList.contains('open');

function confirmSheet(title, text, yesLabel, onYes) {
  sheet(title, `<p class="msg">${text}</p><div class="btns"><button class="btn" id="no">Cancel</button><button class="btn danger" id="yes">${yesLabel}</button></div>`, (h) => {
    $('#no', h).onclick = closeSheet;
    $('#yes', h).onclick = () => { closeSheet(); onYes(); };
  });
}
function nameSheet(title, initial, cta, onOk) {
  sheet(title, `<input class="inp" id="nm" maxlength="24" value="${esc(initial)}" aria-label="Name"><button class="btn primary" id="ok">${cta}</button>`, (h) => {
    const go = () => { const v = $('#nm', h).value.trim(); if (v) { closeSheet(); onOk(v); } };
    $('#ok', h).onclick = go;
    $('#nm', h).addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });
}
/* ---------- dropdown ---------- */
const menuEl = $('#menu');
let menuFor = null, menuT = 0;
function closeMenu() {
  if (!menuFor) return;
  menuFor.classList.remove('open'); menuFor.setAttribute('aria-expanded', 'false'); menuFor = null;
  menuEl.classList.remove('show');
  menuT = setTimeout(() => { if (!menuFor) menuEl.innerHTML = ''; }, 200);
}
function openMenu(btn, opts, value, onPick) {
  if (menuFor === btn) { closeMenu(); return; }
  clearTimeout(menuT); menuFor = null;
  menuEl.innerHTML = `<div class="mscrim"></div><div class="mpop" role="listbox">${opts.map(([v, l]) => `<button role="option" class="mi${String(v) === String(value) ? ' on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const pop = $('.mpop', menuEl), r = btn.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth;
  const below = innerHeight - r.bottom - 10 >= Math.min(h, 160) || r.top < h;
  const top = below ? Math.min(r.bottom + 6, innerHeight - h - 8) : Math.max(8, r.top - h - 6);
  pop.style.top = Math.max(8, top) + 'px';
  pop.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
  pop.style.transformOrigin = `${below ? 'top' : 'bottom'} right`;
  menuFor = btn; btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
  $('.on', pop)?.scrollIntoView({ block: 'nearest' });
  void menuEl.offsetWidth; menuEl.classList.add('show');
  $('.mscrim', menuEl).onclick = closeMenu;
  pop.onclick = (e) => {
    const b = e.target.closest('.mi'); if (!b) return;
    const o = opts.find(([v]) => String(v) === b.dataset.v);
    closeMenu(); onPick(o[0], o[1]);
  };
}

let toastT = 0;
function toast(msg) {
  let t = $('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.append(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
}

/* ---------- scramble ---------- */
let cur = { text: '', official: true }, tok = 0;
const MAXF = { s: 13, m: 15, l: 18 };
// split moves into n rows with equal move counts so every row spans the panel evenly
const moveHtml = (m) => { const x = /^(.*?)(2|')?$/.exec(m); return `<span class="mv">${x[1]}${x[2] ? `<i>${x[2]}</i>` : ''}</span>`; };
function renderScramble() {
  const st = $('#scrText'), box = $('.scr-mid');
  if (!cur.text || st.classList.contains('loading')) return;
  const cs = getComputedStyle(box), toks = cur.text.split(/\s+/).filter(Boolean);
  const W = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
  if (W <= 0) return;
  const need = (f) => toks.reduce((w, t) => w + t.length * f * 0.6, 0) + (toks.length - 1) * f * 0.9;
  let f = MAXF[D.settings.scrSize] || 15;
  while (f > 11 && need(f) > W) f--;
  const gap = toks.length > 1 ? Math.min(Math.max((W - need(f) + (toks.length - 1) * f * 0.9) / (toks.length - 1), f * 0.9), f * 2.6) : 0;
  st.style.fontSize = f + 'px'; st.style.lineHeight = Math.round(f * 1.4) + 'px';
  st.innerHTML = `<div class="sl" style="gap:${gap.toFixed(1)}px">${toks.map(moveHtml).join('')}</div>`;
  st.setAttribute('aria-label', cur.text);
  applyTone();
}
async function loadScramble() {
  const my = ++tok, ev = event(), st = $('#scrText');
  st.textContent = 'Generating scramble…'; st.classList.add('loading'); st.style.fontSize = '';
  $('#net').classList.add('stale'); $('#scrNote').textContent = '';
  const r = await take(ev);
  if (my === tok) showScramble(r);
}
function showScramble(r) {
  const ev = event(), st = $('#scrText');
  cur = r;
  st.classList.remove('loading');
  $('#net').innerHTML = ev.n === 2 || ev.n === 3 ? cubeNet(ev.n, r.text) : '';
  $('#net').classList.remove('stale');
  $('#scrNote').textContent = r.official ? '' : 'Offline fallback, not random-state';
  renderScramble();
  if (hintOpen) renderHint();
  retrig(st, 'swap'); retrig($('#net'), 'swap');
}

/* ---------- data views ---------- */
function refreshHeader() {
  $('#evName').textContent = event().name;
  $('#sessName').textContent = sess().name;
}

const AO = ['Ao5', 'Ao12', 'Ao50', 'Ao100'];
function buildStats() {
  $('#cStats').innerHTML = `<div class="blk"><span class="k">Single</span><b class="v" id="vSingle">–</b><span class="b" id="bSingle">–</span></div>
    <div class="blk"><span class="k">Mean</span><b class="v" id="vMean">–</b><span class="b" id="bMean">–</span></div>`;
  $('#cAvg').innerHTML = AO.map((k) => `<div class="ar"><span>${k}</span><b data-ao="${k}">–</b></div>`).join('')
    + '<div class="ar sub"><span>Sub</span><b id="subV">–</b></div>';
}
function setText(el, txt) {
  if (el.textContent === txt) return;
  el.textContent = txt; retrig(el, 'bump');
}
function refreshStats() {
  const L = sess().solves, d = dec(), sm = summary(L), single = sm.rows[0];
  setText($('#vSingle'), fmt(single.cur, d));
  setText($('#bSingle'), 'Best ' + fmt(single.best, d));
  setText($('#vMean'), fmt(sm.mean, d));
  setText($('#bMean'), `${sm.count} ${sm.count === 1 ? 'solve' : 'solves'}`);
  for (const k of AO) setText($(`[data-ao="${k}"]`), fmt(sm.rows.find((r) => r.k === k).cur, d));
  const sub = subOf(L);
  setText($('#subV'), sub != null ? String(sub) : L.length < 10 ? `${L.length}/10` : '–');
}

function refreshData() { refreshHeader(); refreshStats(); if (S.view === 'solves') renderSolves(); if (S.view === 'stats') renderStats(); }

/* ---------- timer ---------- */
const T = { mode: 'idle', touch: 'none', swallow: false, start: 0, insStart: 0, pen: 0, splits: [], raf: 0, ht: 0 };

function down(e) {
  const hinted = hintOpen;
  setHint(false);
  if (T.mode === 'running') {
    const P = D.settings.phases;
    if (P > 1 && T.splits.length < P - 1) {
      T.splits.push(Math.round(performance.now() - T.start));
      subEl.textContent = `Phase ${T.splits.length + 1} of ${P}`;
      return;
    }
    stop(); T.swallow = true; return;
  }
  if (hinted) return; // the first tap only closes the hint
  if (T.touch !== 'none') return;
  T.touch = 'arming';
  root.classList.add('arming');
  const h = D.settings.hold;
  root.style.setProperty('--hold', h + 'ms');
  if (h === 0) ready(); else T.ht = setTimeout(ready, h);
}
function ready() { T.touch = 'ready'; root.classList.add('ready'); }
function release(cancel) {
  if (T.swallow) { T.swallow = false; return; }
  clearTimeout(T.ht);
  const was = T.touch;
  T.touch = 'none';
  root.classList.remove('arming', 'ready');
  if (was !== 'ready' || cancel) return;
  if (T.mode === 'idle' && D.settings.inspection > 0) inspect(); else run();
}
// the timer starts only from the open middle: below the scramble, between the two stat columns
const inPad = (e) => e.clientY > $('.tools').getBoundingClientRect().bottom
  && e.clientX > $('#cStats').getBoundingClientRect().right && e.clientX < $('#cAvg').getBoundingClientRect().left;
root.addEventListener('pointerdown', (e) => {
  if (T.mode !== 'running' && (S.view !== 'timer' || !inPad(e) || e.target.closest('button, .hint'))) return;
  e.preventDefault(); down(e);
});
addEventListener('pointerup', () => release(false));
addEventListener('pointercancel', () => release(true));

function inspect() {
  T.mode = 'inspect'; T.insStart = performance.now();
  root.classList.remove('idle'); root.classList.add('inspecting');
  const L = D.settings.inspection;
  const tick = () => {
    if (T.mode !== 'inspect') return;
    const el = (performance.now() - T.insStart) / 1000;
    if (el < L) { timeEl.textContent = Math.ceil(L - el); subEl.textContent = 'Inspection'; }
    else if (el < L + 2) { timeEl.textContent = '+2'; subEl.textContent = 'Penalty'; }
    else { timeEl.textContent = 'DNF'; subEl.textContent = 'Penalty'; }
    T.raf = requestAnimationFrame(tick);
  };
  tick();
}
function cancelInspect() {
  if (T.mode !== 'inspect') return;
  cancelAnimationFrame(T.raf); T.mode = 'idle'; root.classList.remove('inspecting');
  timeEl.textContent = fmt(0, dec()); subEl.textContent = '';
}
function run() {
  let pen = 0;
  if (T.mode === 'inspect') {
    cancelAnimationFrame(T.raf);
    const el = (performance.now() - T.insStart) / 1000, L = D.settings.inspection;
    pen = el > L + 2 ? -1 : el > L ? 2000 : 0;
  }
  T.pen = pen; T.splits = []; T.mode = 'running';
  root.classList.remove('inspecting'); root.classList.add('running');
  subEl.textContent = D.settings.phases > 1 ? `Phase 1 of ${D.settings.phases}` : '';
  T.start = performance.now();
  const loop = () => {
    const m = D.settings.solving, ms = performance.now() - T.start;
    timeEl.textContent = m === 'hidden' ? 'Solving' : fmt(ms, m === 'seconds' ? 0 : dec());
    T.raf = requestAnimationFrame(loop);
  };
  loop();
}
function stop() {
  cancelAnimationFrame(T.raf);
  const t = Math.round(performance.now() - T.start);
  T.mode = 'idle';
  root.classList.remove('running');
  const s = { t, pen: T.pen, scr: cur.text, ts: Date.now() };
  if (T.splits.length) s.sp = T.splits;
  let prev = Infinity;
  for (const x of sess().solves) { const v = val(x); if (v < prev) prev = v; }
  const first = sess().solves.length === 0;
  sess().solves.push(s); save(); S.fresh = true;
  timeEl.textContent = solveStr(s, dec());
  subEl.textContent = T.pen === -1 ? 'DNF from inspection' : T.pen > 0 ? '+2 from inspection' : '';
  const isPb = !first && T.pen !== -1 && val(s) < prev;
  if (isPb) subEl.textContent = 'New best';
  retrig(timeEl, isPb ? 'pb' : 'pop');
  refreshData(); loadScramble();
}

$('#bNew').onclick = () => { cancelInspect(); loadScramble(); };
function refreshInsp() {
  const on = D.settings.inspection > 0, b = $('#bInsp');
  b.innerHTML = ic(on ? Eye : EyeOff, 16);
  b.classList.toggle('active', on);
  b.setAttribute('aria-pressed', on);
}
$('#bInsp').onclick = () => {
  if (T.mode !== 'idle') return;
  const st = D.settings;
  if (st.inspection > 0) { st.inspLast = st.inspection; st.inspection = 0; } else st.inspection = st.inspLast || 15;
  save(); refreshInsp(); subEl.textContent = '';
  toast(st.inspection ? `Inspection ${st.inspection} s` : 'Inspection off');
};

/* ---------- cross hint ---------- */
const hintEl = $('#hint'), bHint = $('#bHint');
let hintOpen = false, hintPl = null;
const CROSS_NAME = { U: 'White', D: 'Yellow', F: 'Green', B: 'Blue', R: 'Red', L: 'Orange' };
function renderHint() {
  const body = $('#hintBody');
  hintPl?.destroy(); hintPl = null;
  if (!cur.text || $('#scrText').classList.contains('loading')) { body.innerHTML = '<p class="note">Waiting for the scramble</p>'; return; }
  const neutral = D.settings.crossMode === 'neutral';
  const r = event().n === 3 ? bestCross(cur.text, neutral ? 'UDFBRL' : 'U') : null;
  if (!r) { body.innerHTML = '<p class="note">Cross hints need a 3×3 scramble made of plain face turns.</p>'; return; }
  const name = CROSS_NAME[r.face], n = r.moves.length, sol = onBottom(r.face, r.moves);
  const head = n ? `${name} cross · ${n} ${n === 1 ? 'move' : 'moves'}` : `${name} cross already solved`;
  const extra = `<div class="hint-seg" role="group" aria-label="Cross colour">
    <button data-m="white" aria-pressed="${!neutral}">White</button><button data-m="neutral" aria-pressed="${neutral}">Neutral</button></div>`;
  hintPl = createPlayer(body, { n: 3, base: cur.text.trim().split(/\s+/), steps: sol.map((tok) => ({ tok, kind: 'sol' })), dim: true, head, face: r.face, look: 'D', extra });
}
$('#hintBody').addEventListener('click', (e) => {
  const m = e.target.closest('.hint-seg [data-m]')?.dataset.m;
  if (!m || m === D.settings.crossMode) return;
  D.settings.crossMode = m; save(); renderHint();
});
function setHint(open) {
  if (open === hintOpen) return;
  hintOpen = open;
  hintEl.setAttribute('aria-hidden', !hintOpen); bHint.setAttribute('aria-expanded', hintOpen); bHint.classList.toggle('active', hintOpen);
  root.classList.toggle('hinting', hintOpen);
  if (hintOpen) renderHint();
  else setTimeout(() => { if (!hintOpen) { hintPl?.destroy(); hintPl = null; } }, 400);
}
bHint.onclick = () => setHint(!hintOpen);

/* ---------- cube zoom ---------- */
const zoom = $('#zoom'), netEl = $('#net');
let zoomT = 0;
const flip = (box, r) => {
  const t = box.getBoundingClientRect();
  return `translate(${r.left + r.width / 2 - t.left - t.width / 2}px, ${r.top + r.height / 2 - t.top - t.height / 2}px) scale(${r.width / t.width})`;
};
function openZoom() {
  const svg = $('svg', netEl);
  if (!svg || zoom.classList.contains('on')) return;
  clearTimeout(zoomT);
  zoom.innerHTML = `<div class="zbox">${svg.outerHTML}</div>`;
  const box = zoom.firstElementChild;
  zoom.classList.add('on');
  box.style.transition = 'none';
  box.style.transform = flip(box, netEl.getBoundingClientRect());
  void box.offsetWidth;
  box.style.transition = ''; box.style.transform = '';
  netEl.style.visibility = 'hidden';
  zoom.classList.add('show');
}
function closeZoom() {
  const box = zoom.firstElementChild;
  if (!box || !zoom.classList.contains('show')) return;
  box.style.transform = flip(box, netEl.getBoundingClientRect());
  zoom.classList.remove('show');
  zoomT = setTimeout(() => { zoom.classList.remove('on'); netEl.style.visibility = ''; }, 340);
}
const zoomOpen = () => zoom.classList.contains('show');
netEl.onclick = openZoom;
zoom.onclick = closeZoom;

/* ---------- solves view ---------- */
const vS = $('#vSolves');
// last 50 solves, oldest to newest: singles (faint), Ao5 trend (solid), best single (dot)
function graph(L) {
  const from = Math.max(0, L.length - 50);
  const one = L.slice(from).map(val), avg = one.map((_, i) => ao(L.slice(Math.max(0, from + i - 4), from + i + 1), 5));
  const ok = one.filter(Number.isFinite);
  if (ok.length < 2) return '';
  const min = Math.min(...ok), max = Math.max(...ok);
  const x = (i) => ((i / (one.length - 1)) * 100).toFixed(2), y = (v) => (38 - ((v - min) / (max - min || 1)) * 36).toFixed(2);
  const line = (a, c) => `<polyline class="${c}" points="${a.map((v, i) => (Number.isFinite(v) ? `${x(i)},${y(v)}` : '')).join(' ')}"/>`;
  const best = one.indexOf(min);
  return `<div class="axis"><span>${fmt(max, 1)}</span><span>${fmt(min, 1)}</span></div>
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Last ${one.length} solves with average of 5">
    ${line(one, 'one')}${line(avg, 'avg')}<path class="pb" d="M${x(best)} ${y(min)}h0"/></svg>`;
}
const chip = (k, v) => `<div><span class="k">${k}</span><b class="v">${v}</b></div>`;
const vT = $('#vStats');
function renderStats() {
  const L = sess().solves, d = dec(), sm = summary(L);
  vT.innerHTML = `<div class="stat box">${chip('Mean', fmt(sm.mean, d))}</div><div class="stat box">${chip('Deviation', fmt(sm.dev, d))}</div>
    <div class="stat box">${chip('Solves', sm.count)}</div><div class="stat box graph">${graph(L) || '<div class="empty">Two solves needed for a graph</div>'}</div>`;
  applyTone();
}
function renderSolves() {
  const ins = S.fresh; S.fresh = false;
  const old = $('.list', vS), top = old ? old.scrollTop : 0, L = sess().solves, d = dec();
  const last = L.slice(-5).reverse().map((s) => solveStr(s, d)).join(', ') || '–';
  const rows = L.map((s, i) => i).reverse().map((i) => {
    const s = L[i];
    return `<div class="swipe"><span class="bin">${ic(Trash2, 18)}</span><button class="row${ins && i === L.length - 1 ? ' ins' : ''}" data-i="${i}"><span class="n">${i + 1}</span><span class="t">${solveStr(s, d)}</span><span class="dt">${new Date(s.ts).toLocaleDateString()}</span></button></div>`;
  }).join('');
  vS.innerHTML = `<div class="stat last">${chip('Last 5', last)}</div>
    <div class="sol-head"><span class="note">Tap a solve for details, slide left to delete</span></div>
    <div class="list">${rows || '<div class="empty">No solves yet</div>'}</div>`;
  $('.list', vS).scrollTop = top;
  applyTone();
}
/* a deleted time bursts into cube stickers, then the list closes the gap */
let bursting = false;
function burst(box) {
  const row = box.querySelector('.row'), w = row.offsetWidth, cols = Object.values(COLORS);
  row.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.9 }], { duration: 180, fill: 'forwards' });
  box.querySelector('.bin').animate([{ scale: 1 }, { scale: 1.2 }, { scale: 0 }], { duration: 420, fill: 'forwards' });
  for (let k = 0; k < 24; k++) {
    const bit = document.createElement('i');
    bit.className = 'bit';
    bit.style.cssText = `left:${((k % 12) + 0.5) * (w / 12)}px;top:${k < 12 ? 10 : 24}px;background:${cols[k % cols.length]}`;
    box.append(bit);
    const x = (Math.random() - 0.5) * 70, y = (Math.random() - 0.6) * 60, turn = (Math.random() - 0.5) * 540;
    bit.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translate(${x}px, ${y}px) rotate(${turn / 2}deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x * 1.5}px, ${y + 50}px) rotate(${turn}deg) scale(0.3)`, opacity: 0 },
    ], { duration: 520, easing: 'ease-out', fill: 'forwards' });
  }
  return box.animate([{ height: `${box.offsetHeight}px`, marginBottom: '0px' }, { height: '0px', marginBottom: '0px' }],
    { duration: 200, delay: 420, easing: 'ease-in', fill: 'forwards' }).finished;
}
function removeSolve(i) {
  const box = $(`.row[data-i="${i}"]`, vS)?.parentElement;
  sess().solves.splice(i, 1); save();
  const done = () => { bursting = false; refreshData(); };
  if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  bursting = true; // row numbers are stale until the re-render
  burst(box).then(done, done);
}

/* slide a row left until the bin shows, release to delete */
const BIN = 64;
let sw = null, swiped = false;
vS.addEventListener('pointerdown', (e) => {
  if (bursting) return;
  swiped = false;
  const row = e.target.closest('.row');
  sw = row && e.isPrimary ? { row, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0 } : null;
});
vS.addEventListener('pointermove', (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x;
  if (!swiped) {
    if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - sw.y)) return;
    swiped = true;
    sw.row.setPointerCapture(sw.id);
    sw.row.style.transition = 'none';
  }
  // the row only gives up the bin's width, so its number and time stay on screen
  sw.dx = Math.max(-BIN, Math.min(0, dx));
  sw.row.style.width = `calc(100% - ${-sw.dx}px)`;
  sw.row.parentElement.classList.toggle('del', sw.dx === -BIN);
});
const endSwipe = (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const { row, dx } = sw;
  sw = null;
  if (!swiped) return;
  row.style.transition = '';
  if (e.type === 'pointerup' && dx === -BIN) {
    removeSolve(+row.dataset.i);
  } else { row.style.width = ''; row.parentElement.classList.remove('del'); }
};
vS.addEventListener('pointerup', endSwipe);
vS.addEventListener('pointercancel', endSwipe);
vS.addEventListener('click', (e) => {
  const r = e.target.closest('.row');
  if (r && !swiped && !bursting) openDetail(+r.dataset.i);
});
let scrollT = 0; // rows move over the background, so re-pick their colours after scrolling
vS.addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(applyTone, 80); }, true);

function openDetail(i) {
  const s = sess().solves[i], d = dec(), ev = EVENTS.find((e) => e.id === sess().event);
  const canAnalyze = !!(ev && ev.n && ev.n <= 3 && s.scr && s.scr.trim().split(/\s+/).every(isMove));
  const phases = s.sp ? [...s.sp, s.t].map((v, k, a) => fmt(v - (k ? a[k - 1] : 0), d)).join(' · ') : '';
  const pen = (v, l) => `<button data-v="${v}" class="${(s.pen || 0) === v ? 'on' : ''}" aria-pressed="${(s.pen || 0) === v}">${l}</button>`;
  sheet(`Solve ${i + 1}`, `<div class="big">${solveStr(s, d)}</div>
    <p class="note">${new Date(s.ts).toLocaleString()}${phases ? `<br>Phases ${phases}` : ''}</p>
    <p class="scr-mini">${esc(s.scr || '')}</p>
    <div class="seg wide" id="pen">${pen(2000, '+2')}${pen(-1, 'DNF')}</div>
    <div class="btns"><button class="btn" id="use"${s.scr ? '' : ' disabled'}>Use scramble</button><button class="btn" id="an"${canAnalyze ? '' : ' disabled'}>Analyze</button><button class="btn" id="cp">Copy</button><button class="btn danger" id="del">Delete</button></div>`, (h) => {
    $('#pen', h).onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const v = +b.dataset.v;
      s.pen = (s.pen || 0) === v ? 0 : v;
      save(); refreshData();
      h.querySelectorAll('#pen button').forEach((x) => {
        const on = (s.pen || 0) === +x.dataset.v;
        x.classList.toggle('on', on); x.setAttribute('aria-pressed', on);
      });
      $('.big', h).textContent = solveStr(s, d);
    };
    $('#use', h).onclick = () => { tok++; closeSheet(); showView('timer'); showScramble({ text: s.scr, official: true }); };
    $('#an', h).onclick = () => openAnalysis(i);
    $('#cp', h).onclick = async () => { try { await navigator.clipboard.writeText(s.scr || ''); toast('Scramble copied'); } catch { toast('Copy failed'); } };
    $('#del', h).onclick = () => { closeSheet(); removeSolve(i); };
  }, 'solve');
}

function openAnalysis(i) {
  const s = sess().solves[i], n = EVENTS.find((e) => e.id === sess().event).n;
  const scr = s.scr.trim().split(/\s+/);
  const words = (t) => t.trim().split(/\s+/).filter(Boolean);
  sheet('Scramble analysis', `<div id="plHost"></div>
    <input class="inp" id="rec" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Your solution" placeholder="Your solution: R U R' U' ..." value="${esc(s.rec || '')}">
    <p class="note" id="recN"></p>
    <div class="btns"><button class="btn" id="back">Back to solve</button></div>`, (h) => {
    const rec = $('#rec', h);
    let auto = null, failed = false, pl = null;
    const solveCross3 = () => {
      const stages = solveCFOP(s.scr, D.settings.crossMode === 'neutral' ? 'UDFBRL' : 'U');
      if (!stages) { auto = null; failed = true; return; }
      auto = stages.flatMap((g) => g.moves);
      labels = {};
      let at = 0;
      for (const g of stages) { labels[at] = `${g.label} · ${g.moves.filter((m) => !/^[xyz]/.test(m)).length}`; at += g.moves.length; }
    };
    let labels = {}, info = '';
    if (n === 3) solveCross3();
    const build = () => {
      const w = words(rec.value), ok = w.filter(isMove), bad = w.filter((x) => !isMove(x));
      // starts on the scrambled cube; plays the typed solution, or the solver's when none is typed
      const moves = ok.length ? ok : auto || [];
      const end = applyScramble(n, s.scr);
      moves.forEach((t) => turn(end, n, t));
      $('#recN', h).textContent = [
        bad.length && `Skipped ${bad.join(' ')}. Only face turns (U R F D L B, ' and 2) are supported.`,
        ok.length && !isSolved(end) && 'This solution leaves the cube unsolved.',
      ].filter(Boolean).join(' ');
      info = ok.length ? '' : auto ? `${n === 3 ? 'CFOP' : 'Solver'} · ${auto.filter((m) => !/^[xyz]/.test(m)).length} moves` : failed ? 'Solver unavailable' : 'Solving…';
      const el = $('.pl-info', h);
      if (el) el.textContent = info;
      return moves.map((tok, j) => ({ tok, kind: 'sol', label: ok.length ? '' : labels[j] }));
    };
    const neutral = D.settings.crossMode === 'neutral';
    const extra = n === 3 ? `<div class="hint-seg" role="group" aria-label="Cross colour">
      <button data-m="white" aria-pressed="${!neutral}">White</button><button data-m="neutral" aria-pressed="${neutral}">Neutral</button></div>` : '';
    pl = createPlayer($('#plHost', h), { n, base: scr, steps: build(), extra });
    $('.pl-info', h).textContent = info;
    $('#plHost', h).addEventListener('click', (e) => {
      const btn = e.target.closest('.hint-seg [data-m]');
      if (!btn) return;
      D.settings.crossMode = btn.dataset.m; save(); solveCross3(); pl.set(build());
      h.querySelectorAll('.hint-seg [data-m]').forEach((x) => x.setAttribute('aria-pressed', x === btn));
    });
    if (n !== 3) solveScramble(n, s.scr).then((m) => { auto = m; }, () => { failed = true; }).then(() => { if (rec.isConnected) pl.set(build(), true); });
    rec.addEventListener('input', () => { s.rec = rec.value.trim(); save(); pl.set(build(), true); });
    $('#back', h).onclick = () => { pl.destroy(); openDetail(i); };
  }, 'dlg an');
}

/* ---------- navigation ---------- */
const trainer = createTrainer($('#vCross'), { menu: openMenu, chevron: ic(ChevronDown, 16), changed: () => applyTone() });
const VIEWS = { timer: ['#vTimer', '#tTimer'], solves: ['#vSolves', '#tSolves'], stats: ['#vStats', '#tStats'], cross: ['#vCross', '#tCross'], metro: ['#vMetro', '#tCross'], alg: ['#vAlg', '#tCross'] };
const metro = createMetronome($('#vMetro'), { changed: () => applyTone() });
const algs = createAlgs($('#vAlg'), { changed: () => applyTone() });
const UTILS = [['cross', 'Cross trainer'], ['metro', 'Metronome'], ['alg', 'Algorithms']];
function showView(v) {
  if (v === S.view || T.mode !== 'idle') return;
  S.view = v;
  for (const [k, [view, tab]] of Object.entries(VIEWS)) { $(view).hidden = k !== v; $(tab).classList.toggle('on', tab === VIEWS[v][1]); }
  $('.tabs').dataset.v = VIEWS[v][1] === '#tCross' ? 'cross' : v;
  if (v !== 'metro') metro.stop();
  setHint(false);
  if (v === 'solves') renderSolves();
  if (v === 'stats') renderStats();
  if (v === 'cross') trainer.show();
  if (v === 'metro') metro.show();
  if (v === 'alg') algs.show();
  retrig($(VIEWS[v][0]), 'enter');
  applyTone();
}
for (const [k, [, tab]] of Object.entries(VIEWS)) $(tab).onclick = () => showView(k);
$('#tCross').onclick = (e) => { if (T.mode === 'idle') openMenu(e.currentTarget, UTILS, S.view, showView); };

function switchSession(id) {
  const s = D.sessions.find((x) => x.id === id); if (!s) return;
  const evChanged = s.event !== D.event;
  D.event = s.event; D.current = id; D.last[s.event] = id; save();
  cancelInspect();
  timeEl.textContent = fmt(0, dec()); subEl.textContent = '';
  refreshData();
  if (evChanged) loadScramble();
}
function sessionsBody() {
  const groups = EVENTS.map((e) => [e, D.sessions.filter((s) => s.event === e.id)]).filter(([, l]) => l.length);
  return `<button class="btn" id="add">${ic(Plus, 16)} New session</button>` + groups.map(([e, l]) => `<h3 class="sec"><i></i>${e.name}</h3>
    <div class="opts">${l.map((s) => `<button class="opt${s.id === D.current ? ' on' : ''}" data-id="${s.id}"><b>${esc(s.name)}</b><span>${s.solves.length} solves</span></button>`).join('')}</div>`).join('');
}
function newSessionDialog() {
  let ev = D.event;
  const nextName = (id) => `Session ${D.sessions.filter((s) => s.event === id).length + 1}`;
  sheet('New session', `<div class="nsl">
    <div class="nsl-a"><label class="lbl" for="nm">Session name</label><input class="inp" id="nm" maxlength="24" autocomplete="off" value="${esc(nextName(ev))}"><button class="btn primary" id="ok">Create session</button></div>
    <div class="nsl-b"><span class="lbl">Cube</span><div class="pzs">${EVENTS.map((e) => `<button class="pz${e.id === ev ? ' on' : ''}" data-ev="${e.id}">${e.name}</button>`).join('')}</div></div></div>`, (h) => {
    const nm = $('#nm', h);
    const go = () => {
      const v = nm.value.trim(); if (!v) return;
      const s = newSession(ev, v); save(); closeSheet(); switchSession(s.id);
    };
    h.onclick = (e) => {
      const pz = e.target.closest('.pz');
      if (pz) {
        if (/^Session \d+$/.test(nm.value)) nm.value = nextName(pz.dataset.ev);
        ev = pz.dataset.ev;
        h.querySelectorAll('.pz').forEach((b) => b.classList.toggle('on', b === pz));
      } else if (e.target.closest('#ok')) go();
    };
    nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }, 'dlg bare');
}
$('#bSess').onclick = () => {
  sheet('Sessions', sessionsBody(), (h) => {
    h.onclick = (e) => {
      const b = e.target.closest('.opt');
      if (b) { closeSheet(); switchSession(b.dataset.id); }
      else if (e.target.closest('#add')) newSessionDialog();
    };
  });
};

/* ---------- settings ---------- */
const ROWS = [
  ['Timer'],
  ['select', 'Hold time', 'hold', [[0, 'Off'], [300, '0.3 s'], [500, '0.5 s'], [1000, '1 s']]],
  ['select', 'Multiphase', 'phases', [[1, 'Off'], [2, '2 phases'], [3, '3 phases'], [4, '4 phases']]],
  ['select', 'While solving', 'solving', [['decimals', 'Show decimals'], ['seconds', 'Seconds only'], ['hidden', 'Hide time']]],
  ['Inspection'],
  ['select', 'Inspection length', 'inspection', [[0, 'Off'], [5, '5 s'], [10, '10 s'], [15, '15 s (WCA)']]],
  ['Display'],
  ['select', 'Decimals', 'decimals', [[3, '3'], [2, '2'], [1, '1']]],
  ['select', 'Scramble size', 'scrSize', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']]],
  ['Appearance'],
  ['toggle', 'Dark mode', 'dark'],
  ['media'],
  ['select', 'Background dim', 'dim', [[0, '0%'], [15, '15%'], [35, '35%'], [50, '50%'], [65, '65%']]],
  ['select', 'Background blur', 'blur', [[0, 'Off'], [4, '4 px'], [8, '8 px'], [16, '16 px']]],
  ['General'],
  ['toggle', 'Keep screen on', 'keepOn'],
];
let bgName = '';
function settingsBody() {
  const st = D.settings;
  const rows = ROWS.map((r) => {
    if (r.length === 1 && r[0] !== 'media') return `<h3 class="sec"><i></i>${r[0]}</h3>`;
    if (r[0] === 'select') {
      const o = r[3].find(([v]) => String(v) === String(st[r[2]])) || r[3][0];
      return `<div class="srow panel"><span>${r[1]}</span><button class="dd" data-dd="${r[2]}" aria-haspopup="listbox" aria-expanded="false"><span>${o[1]}</span>${ic(ChevronDown, 16)}</button></div>`;
    }
    if (r[0] === 'toggle') return `<div class="srow panel"><span>${r[1]}</span><button class="sw" role="switch" data-t="${r[2]}" aria-checked="${!!st[r[2]]}" aria-label="${r[1]}"></button></div>`;
    return `<div class="srow col panel"><span>Background image / video</span><span class="note" id="bgn">${esc(bgName || 'None')}</span>
      <div class="btns"><button class="btn" id="bgPick">Choose</button><button class="btn" id="bgRm"${bgName ? '' : ' disabled'}>Remove</button></div>
      <input type="file" id="bgFile" accept="image/*,video/*" hidden></div>`;
  }).join('');
  return rows + `<div class="grid2"><button class="btn" id="aCopy">Copy times</button><button class="btn" id="aRen">Rename session</button><button class="btn" id="aClr">Clear session</button><button class="btn danger" id="aDel">Delete session</button></div>`;
}
$('#bSet').onclick = () => {
  sheet('Settings', settingsBody(), (h) => {
    h.onclick = (e) => {
      const dd = e.target.closest('.dd');
      if (dd) {
        const k = dd.dataset.dd, row = ROWS.find((r) => r[2] === k);
        openMenu(dd, row[3], D.settings[k], (v, label) => {
          D.settings[k] = v; dd.firstElementChild.textContent = label;
          save(); applySettings();
          if (k === 'decimals') refreshData();
          if (k === 'inspection') { subEl.textContent = ''; refreshInsp(); }
          if (k === 'scrSize') renderScramble();
        });
        return;
      }
      const sw = e.target.closest('.sw');
      if (sw) { const k = sw.dataset.t; D.settings[k] = !D.settings[k]; sw.setAttribute('aria-checked', D.settings[k]); save(); applySettings(); }
    };
    $('#bgPick', h).onclick = () => $('#bgFile', h).click();
    $('#bgFile', h).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { await kvSet('bg', { blob: f, type: f.type, name: f.name }); bgName = f.name; await loadBg(); $('#bgn', h).textContent = f.name; $('#bgRm', h).disabled = false; }
      catch { toast('Could not save file'); }
    };
    $('#bgRm', h).onclick = async () => { await kvDel('bg'); bgName = ''; await loadBg(); $('#bgn', h).textContent = 'None'; $('#bgRm', h).disabled = true; };
    $('#aCopy', h).onclick = async () => {
      const txt = sess().solves.map((s, i) => `${i + 1}. ${solveStr(s, dec())}`).join('\n');
      try { await navigator.clipboard.writeText(txt); toast('Times copied'); } catch { toast('Copy failed'); }
    };
    $('#aRen', h).onclick = () => nameSheet('Rename session', sess().name, 'Save', (v) => { sess().name = v; save(); refreshHeader(); });
    $('#aClr', h).onclick = () => confirmSheet('Clear session', 'Delete every solve in this session?', 'Clear', () => { sess().solves = []; save(); refreshData(); });
    $('#aDel', h).onclick = () => confirmSheet('Delete session', 'Delete this session and all its solves?', 'Delete', () => {
      D.sessions = D.sessions.filter((s) => s.id !== D.current);
      delete D.last[D.event]; ensureSession(D.event); refreshData();
    });
  });
};

let themeT = 0;
function applySettings() {
  const st = D.settings, r = document.documentElement;
  const theme = st.dark ? 'dark' : 'light';
  if (r.dataset.theme && r.dataset.theme !== theme) {
    r.classList.add('theming'); clearTimeout(themeT);
    themeT = setTimeout(() => r.classList.remove('theming'), 500);
  }
  r.dataset.theme = theme;
  r.style.setProperty('--dim', st.dim / 100);
  r.style.setProperty('--bgblur', st.blur + 'px');
  applyTone();
  wake();
  if (Capacitor.isNativePlatform()) {
    StatusBar.setStyle({ style: st.dark ? Style.Dark : Style.Light }).catch(() => {});
    if (Capacitor.getPlatform() === 'android') StatusBar.setBackgroundColor({ color: st.dark ? '#0a0e17' : '#eef3f8' }).catch(() => {});
  }
}

/* each control picks light or dark text from the part of the background behind it */
const TONED = '#bSet, #bSess, .tabs, #bInsp, #bHint, .scr-mid, .mv, #bNew, #time, #sub, #cStats, #cAvg, .stat, .sol-head, .row, .ct-scr, .ct-lv, .ct-ext, [data-c="new"], [data-c="hint"], .ct-r';
let toneT = 0, toneRaf = 0;
// several events can ask in the same frame; measure once
function applyTone() { toneRaf ||= requestAnimationFrame(toneNow); }
function toneNow() {
  toneRaf = 0;
  const st = D.settings, el = $('#bg video, #bg img'), read = el && sampler(el);
  const base = st.dark ? 'light' : 'dark';
  // text = the opposite hue of what is behind it, pushed to near-black or near-white
  const toneOf = (node) => {
    const c = read && read(node.getBoundingClientRect());
    if (!c) { node.style.removeProperty('--tx'); return base; }
    const d = st.dim / 100, rgb = c.map((v) => v * (1 - d) + 0.04 * d);
    const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const was = node.dataset.text; // hysteresis so video doesn't flicker
    const dark = 0.2126 * r + 0.7152 * g + 0.0722 * b > (was === 'dark' ? 0.16 : was === 'light' ? 0.22 : 0.19);
    const max = Math.max(...rgb), chroma = max - Math.min(...rgb), i = rgb.indexOf(max);
    const hue = chroma ? 60 * ((rgb[(i + 1) % 3] - rgb[(i + 2) % 3]) / chroma + 2 * i) : 0;
    node.style.setProperty('--tx', `hsl(${Math.round(hue + 540) % 360} ${Math.round(chroma * 100)}% ${dark ? 8 : 97}%)`);
    return dark ? 'dark' : 'light';
  };
  root.dataset.text = toneOf(root);
  root.querySelectorAll(TONED).forEach((n) => {
    if (!n.offsetParent) return;
    if (n.classList.contains('row')) { // long sessions: leave rows that are scrolled out of view
      const r = n.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
    }
    n.dataset.text = toneOf(n);
  });
}
function watchBg() {
  clearInterval(toneT); toneT = 0;
  const el = $('#bg video, #bg img');
  if (el) {
    el.addEventListener(el.tagName === 'VIDEO' ? 'loadeddata' : 'load', applyTone, { once: true });
    if (el.tagName === 'VIDEO') toneT = setInterval(() => { if (!document.hidden) applyTone(); }, 400);
  }
  applyTone();
}
addEventListener('resize', () => applyTone());
$('#app').addEventListener('animationend', () => applyTone()); // re-measure once things stop moving

// Android WebView draws a play icon for a video with no poster
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
function revealBg(el, saved) {
  const media = el.querySelector('video, img'), show = () => media.classList.add('ready');
  if (media.tagName === 'IMG') return media.decode().then(show, show);
  if (saved.frame) el.style.backgroundImage = `url(${saved.frame})`;
  const loaded = new Promise((done) => media.addEventListener('error', done, { once: true }) || media.addEventListener('loadeddata', () => {
    show(); done();
    if (saved.frame) return;
    const c = document.createElement('canvas');
    c.width = 960; c.height = Math.round((960 * media.videoHeight) / media.videoWidth) || 540;
    c.getContext('2d').drawImage(media, 0, 0, c.width, c.height);
    kvSet('bg', { ...saved, frame: c.toDataURL('image/jpeg', 0.82) }).catch(() => {});
  }, { once: true }));
  media.play().catch(() => {});
  return loaded;
}
let bgUrl = '';
async function loadBg() {
  const el = $('#bg');
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  bgUrl = ''; el.innerHTML = ''; el.style.backgroundImage = '';
  let b = null;
  try { b = await kvGet('bg'); } catch {}
  bgName = b ? b.name : '';
  document.documentElement.classList.toggle('has-bg', !!b);
  if (!b) return watchBg();
  bgUrl = URL.createObjectURL(b.blob);
  el.innerHTML = (b.type || '').startsWith('video')
    ? `<video src="${bgUrl}" poster="${BLANK}" preload="auto" autoplay muted loop playsinline></video><div class="dim"></div>`
    : `<img src="${bgUrl}" alt=""><div class="dim"></div>`;
  const shown = revealBg(el, b);
  watchBg();
  return shown;
}

let wl = null;
async function wake() {
  try {
    if (D.settings.keepOn && navigator.wakeLock && !wl) {
      wl = await navigator.wakeLock.request('screen');
      wl.addEventListener('release', () => { wl = null; });
    } else if (!D.settings.keepOn && wl) { await wl.release(); wl = null; }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); else saveNow(); });

App.addListener('backButton', () => {
  if (menuFor) closeMenu();
  else if (zoomOpen()) closeZoom();
  else if (sheetOpen()) closeSheet();
  else if (S.view !== 'timer') showView('timer');
  else App.exitApp();
}).catch(() => {});

new ResizeObserver(() => renderScramble()).observe($('.scr-mid'));
document.fonts?.ready.then(renderScramble);

/* ---------- boot ---------- */
ensureSession(D.event);
applySettings();
const bgReady = loadBg();
timeEl.textContent = fmt(0, dec());
subEl.textContent = '';
buildStats();
refreshInsp();
refreshData();
// hold the splash until both are on screen (4 s at most) and the intro has played
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
Promise.all([Promise.race([Promise.allSettled([bgReady, loadScramble()]), wait(4000)]), wait(1200)]).then(() => {
  const el = $('#splash');
  el.classList.add('done'); setTimeout(() => el.remove(), 350);
});
