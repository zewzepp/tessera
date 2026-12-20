import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './style.css';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { createElement, Settings, Eye, EyeOff, RefreshCw, ChevronDown, Trash2, X, Plus } from 'lucide';
import { D, EVENTS, save, saveNow, sess, event, ensureSession, newSession, kvSet, kvGet, kvDel } from './store.js';
import { val, fmt, solveStr, summary, subOf } from './stats.js';
import { take } from './scramble.js';
import { cubeNet } from './cube.js';
import { drawChart } from './chart.js';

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
    <button class="ttl" id="bSess" aria-label="Choose puzzle and session"><span class="ev"><span id="evName"></span>${ic(ChevronDown, 16)}</span><span id="sessName"></span></button>
    <nav class="tabs well" data-v="timer"><button id="tTimer" class="on">Timer</button><button id="tSolves">Solves</button></nav>
  </header>
  <div id="vTimer" class="view">
    <section class="scr">
      <button class="ibtn panel" id="bInsp" aria-label="Toggle inspection" aria-pressed="false"></button>
      <div class="scr-mid well"><p id="scrText" class="scr-text"></p><span id="scrNote" class="note"></span></div>
      <button class="ibtn panel" id="bNew" aria-label="New scramble">${ic(RefreshCw, 16)}</button>
    </section>
    <div id="pad" class="pad"><div id="time" class="time">0.000</div><div id="holdbar" class="holdbar"></div><div id="sub" class="sub"></div></div>
    <section class="bot">
      <div class="statsL" id="sideL"></div>
      <section class="chartbox well"><span id="legend" class="legend"></span><button id="rngBtn" class="chip" aria-label="Chart range"></button><div id="chart"></div></section>
      <button id="net" class="net panel" aria-label="Enlarge cube"></button>
      <aside class="statsR" id="sideR"></aside>
    </section>
  </div>
  <div id="vSolves" class="view" hidden></div>
</div>
<div id="host"></div>
<div id="zoom"></div>`;

const root = $('#root'), timeEl = $('#time'), subEl = $('#sub'), pad = $('#pad'), host = $('#host');
const S = { view: 'timer', sel: new Set(), selMode: false };
const dec = () => D.settings.decimals;

/* ---------- sheets ---------- */
let closeT = 0;
function sheet(title, body, bind) {
  clearTimeout(closeT);
  host.innerHTML = `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="${title}">
    <div class="sheet-h"><h2>${title}</h2><button class="ibtn sm" id="sClose" aria-label="Close">${ic(X)}</button></div>
    <div class="sheet-b">${body}</div></div>`;
  $('.scrim', host).onclick = closeSheet;
  $('#sClose', host).onclick = closeSheet;
  requestAnimationFrame(() => host.classList.add('open'));
  if (bind) bind(host);
}
function closeSheet() {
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
let toastT = 0;
function toast(msg) {
  let t = $('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.append(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
}

/* ---------- scramble ---------- */
let cur = { text: '', official: true }, tok = 0;
async function loadScramble() {
  const my = ++tok, ev = event(), st = $('#scrText');
  st.textContent = 'Generating scramble…'; st.classList.add('loading');
  $('#net').innerHTML = ''; $('#scrNote').textContent = '';
  const r = await take(ev);
  if (my !== tok) return;
  cur = r;
  st.classList.remove('loading'); st.textContent = r.text;
  $('#net').innerHTML = ev.n === 2 || ev.n === 3 ? cubeNet(ev.n, r.text) : '';
  $('#scrNote').textContent = r.official ? '' : 'Offline fallback, not random-state';
  retrig(st, 'swap'); retrig($('#net'), 'swap');
}

/* ---------- data views ---------- */
function refreshHeader() {
  $('#evName').textContent = event().name;
  $('#sessName').textContent = sess().name;
}

const AO = ['Ao5', 'Ao12', 'Ao50', 'Ao100'];
const card = (k, i) => `<div class="stat cmp panel" style="--i:${i}"><span class="k">${k}</span><b class="v" data-cur="${k}">–</b><span class="b" data-best="${k}">–</span></div>`;
function buildStats() {
  $('#sideL').innerHTML = card('Single', 0) + card('Mean', 1);
  $('#sideR').innerHTML = `<div class="aos panel" style="--i:3">${AO.map((k) => `<div class="ar"><span>${k}</span><b data-ao="${k}">–</b></div>`).join('')}</div>
    <div class="subc panel" style="--i:4"><span>Sub</span><b id="subV">–</b></div>`;
}
function setText(el, txt) {
  if (el.textContent === txt) return;
  el.textContent = txt; retrig(el, 'bump');
}
function refreshStats() {
  const L = sess().solves, d = dec(), sm = summary(L), single = sm.rows[0];
  setText($('[data-cur="Single"]'), fmt(single.cur, d));
  setText($('[data-best="Single"]'), 'Best ' + fmt(single.best, d));
  setText($('[data-cur="Mean"]'), fmt(sm.mean, d));
  setText($('[data-best="Mean"]'), `${sm.count} ${sm.count === 1 ? 'solve' : 'solves'}`);
  for (const k of AO) setText($(`[data-ao="${k}"]`), fmt(sm.rows.find((r) => r.k === k).cur, d));
  const sub = subOf(L);
  setText($('#subV'), sub != null ? String(sub) : L.length < 10 ? `${L.length}/10` : '–');
}

const legendDefault = '<i class="k dot"></i>Single<i class="k ln"></i>Ao12';
let chartW = 0;
function refreshChart(animate = false) {
  const r = D.settings.range;
  chartW = $('#chart').clientWidth;
  $('#rngBtn').textContent = 'Last ' + r;
  $('#legend').innerHTML = legendDefault;
  drawChart($('#chart'), sess().solves, r, (p) => {
    $('#legend').innerHTML = p
      ? `#${p.i + 1} <b>${Number.isFinite(p.v) ? fmt(p.v, dec()) : 'DNF'}</b>${p.a != null ? ` · Ao12 <b>${fmt(p.a, dec())}</b>` : ''}`
      : legendDefault;
  }, animate);
}
$('#rngBtn').onclick = () => {
  const o = [25, 50, 100];
  D.settings.range = o[(o.indexOf(D.settings.range) + 1) % 3]; save(); refreshChart(true);
};

function refreshData() { refreshHeader(); refreshStats(); refreshChart(); if (S.view === 'solves') renderSolves(); }

/* ---------- timer ---------- */
const T = { mode: 'idle', touch: 'none', swallow: false, start: 0, insStart: 0, pen: 0, splits: [], raf: 0, ht: 0 };

function down(e) {
  e.preventDefault();
  if (T.mode === 'running') {
    const P = D.settings.phases;
    if (P > 1 && T.splits.length < P - 1) {
      T.splits.push(Math.round(performance.now() - T.start));
      subEl.textContent = `Phase ${T.splits.length + 1} of ${P}`;
      return;
    }
    stop(); T.swallow = true; return;
  }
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
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture?.(e.pointerId); down(e); });
pad.addEventListener('pointerup', () => release(false));
pad.addEventListener('pointercancel', () => release(true));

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
  timeEl.textContent = fmt(0, dec()); subEl.textContent = idleHint();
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
  sess().solves.push(s); save();
  timeEl.textContent = solveStr(s, dec());
  subEl.textContent = T.pen === -1 ? 'DNF from inspection' : T.pen > 0 ? '+2 from inspection' : '';
  const isPb = !first && T.pen !== -1 && val(s) < prev;
  if (isPb) subEl.textContent = 'New best';
  retrig(timeEl, isPb ? 'pb' : 'pop');
  refreshData(); loadScramble();
}
const idleHint = () => (D.settings.inspection > 0 ? 'Hold, release to start inspection' : 'Hold, release to start');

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
  save(); refreshInsp(); subEl.textContent = idleHint();
  toast(st.inspection ? `Inspection ${st.inspection} s` : 'Inspection off');
};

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
function renderSolves() {
  const old = $('.list', vS), top = old ? old.scrollTop : 0, L = sess().solves, d = dec(), n = S.sel.size, sm = summary(L);
  const sumChips = [['Mean', fmt(sm.mean, d)], ['Deviation', fmt(sm.dev, d)], ['Solves', sm.count], ['Last 5', L.slice(-5).reverse().map((s) => solveStr(s, d)).join('  ') || '–']]
    .map(([k, v]) => `<div class="stat panel"><span class="k">${k}</span><b class="v">${v}</b></div>`).join('');
  const rows = L.map((s, i) => i).reverse().map((i) => {
    const s = L[i];
    return `<button class="row${S.sel.has(i) ? ' sel' : ''}" data-i="${i}"><span class="n">${i + 1}</span><span class="t">${solveStr(s, d)}</span><span class="dt">${new Date(s.ts).toLocaleDateString()}</span></button>`;
  }).join('');
  vS.innerHTML = `<div class="sum">${sumChips}</div><div class="sol-head"><span class="note">${n ? n + ' selected' : 'Tap a solve for details, hold to select'}</span>
    ${S.selMode ? `<div class="sol-actions"><button class="pill panel" id="selAll">Select all</button><button class="ibtn sm panel" id="selDel" aria-label="Delete selected" ${n ? '' : 'disabled'}>${ic(Trash2, 16)}</button></div>` : ''}</div>
    <div class="list">${rows || '<div class="empty">No solves yet</div>'}</div>`;
  $('.list', vS).scrollTop = top;
}
let lp = 0, lpFired = false;
vS.addEventListener('pointerdown', (e) => {
  const r = e.target.closest('.row'); if (!r) return;
  lpFired = false;
  lp = setTimeout(() => { lpFired = true; S.selMode = true; S.sel.add(+r.dataset.i); renderSolves(); }, 450);
});
['pointerup', 'pointercancel', 'pointerleave', 'pointermove'].forEach((t) => vS.addEventListener(t, () => clearTimeout(lp)));
vS.addEventListener('click', (e) => {
  if (e.target.closest('#selAll')) { sess().solves.forEach((_, i) => S.sel.add(i)); renderSolves(); return; }
  if (e.target.closest('#selDel')) {
    const n = S.sel.size;
    confirmSheet('Delete solves', `Delete ${n} selected solve${n > 1 ? 's' : ''}? This cannot be undone.`, 'Delete', () => {
      sess().solves = sess().solves.filter((_, i) => !S.sel.has(i));
      S.sel.clear(); S.selMode = false; save(); refreshData();
    });
    return;
  }
  const r = e.target.closest('.row'); if (!r) return;
  if (lpFired) { lpFired = false; return; }
  const i = +r.dataset.i;
  if (S.selMode) {
    S.sel.has(i) ? S.sel.delete(i) : S.sel.add(i);
    if (!S.sel.size) S.selMode = false;
    renderSolves();
  } else openDetail(i);
});

function openDetail(i) {
  const s = sess().solves[i], d = dec();
  const phases = s.sp ? [...s.sp, s.t].map((v, k, a) => fmt(v - (k ? a[k - 1] : 0), d)).join(' · ') : '';
  sheet(`Solve ${i + 1}`, `<div class="big">${solveStr(s, d)}</div>
    <p class="note">${new Date(s.ts).toLocaleString()}${phases ? `<br>Phases ${phases}` : ''}</p>
    <p class="scr-mini">${esc(s.scr || '')}</p>
    <div class="seg wide" id="pen">${[['OK', 0], ['+2', 2000], ['DNF', -1]].map(([l, v]) => `<button data-v="${v}" class="${(s.pen || 0) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="btns"><button class="btn" id="cp">Copy scramble</button><button class="btn danger" id="del">Delete</button></div>`, (h) => {
    $('#pen', h).onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      s.pen = +b.dataset.v; save(); refreshData(); openDetail(i);
    };
    $('#cp', h).onclick = async () => { try { await navigator.clipboard.writeText(s.scr || ''); toast('Scramble copied'); } catch { toast('Copy failed'); } };
    $('#del', h).onclick = () => { sess().solves.splice(i, 1); save(); closeSheet(); refreshData(); };
  });
}

/* ---------- navigation ---------- */
function showView(v) {
  S.view = v;
  const a = $('#vTimer'), b = vS;
  a.hidden = v !== 'timer'; b.hidden = v !== 'solves';
  $('.tabs').dataset.v = v;
  $('#tTimer').classList.toggle('on', v === 'timer'); $('#tSolves').classList.toggle('on', v === 'solves');
  if (v === 'solves') { S.sel.clear(); S.selMode = false; renderSolves(); } else refreshChart(true);
  retrig(v === 'timer' ? a : b, 'enter');
}
$('#tTimer').onclick = () => showView('timer');
$('#tSolves').onclick = () => showView('solves');

function switchSession(id) {
  D.current = id; D.last[event().id] = id; save();
  S.sel.clear(); S.selMode = false;
  timeEl.textContent = fmt(0, dec()); subEl.textContent = idleHint();
  refreshData(); refreshChart(true);
}
function sessionsBody() {
  const list = D.sessions.filter((s) => s.event === D.event);
  return `<h3 class="sec"><i></i>Puzzle</h3>
    <div class="pzs">${EVENTS.map((e) => `<button class="pz${e.id === D.event ? ' on' : ''}" data-ev="${e.id}">${e.name}</button>`).join('')}</div>
    <h3 class="sec"><i></i>Sessions</h3>
    <div class="opts">${list.map((s) => `<button class="opt${s.id === D.current ? ' on' : ''}" data-id="${s.id}"><b>${esc(s.name)}</b><span>${s.solves.length} solves</span></button>`).join('')}</div>
    <button class="btn" id="add">${ic(Plus, 16)} New session</button>`;
}
$('#bSess').onclick = () => {
  sheet('Puzzle and session', sessionsBody(), (h) => {
    h.onclick = (e) => {
      const pz = e.target.closest('.pz');
      if (pz) {
        if (pz.dataset.ev === D.event) return;
        ensureSession(pz.dataset.ev); cancelInspect();
        timeEl.textContent = fmt(0, dec()); subEl.textContent = idleHint();
        refreshData(); loadScramble();
        $('.sheet-b', h).innerHTML = sessionsBody();
        return;
      }
      const b = e.target.closest('.opt');
      if (b) { closeSheet(); switchSession(b.dataset.id); return; }
      if (e.target.closest('#add')) {
        const n = D.sessions.filter((s) => s.event === D.event).length;
        nameSheet('New session', `Session ${n + 1}`, 'Create', (v) => { const s = newSession(D.event, v); save(); switchSession(s.id); });
      }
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
    if (r[0] === 'select') return `<label class="srow panel"><span>${r[1]}</span><select data-k="${r[2]}">${r[3].map(([v, l]) => `<option value="${v}"${String(st[r[2]]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
    if (r[0] === 'toggle') return `<div class="srow panel"><span>${r[1]}</span><button class="sw" role="switch" data-t="${r[2]}" aria-checked="${!!st[r[2]]}" aria-label="${r[1]}"></button></div>`;
    return `<div class="srow col panel"><span>Background image / video</span><span class="note" id="bgn">${esc(bgName || 'None')}</span>
      <div class="btns"><button class="btn" id="bgPick">Choose</button><button class="btn" id="bgRm"${bgName ? '' : ' disabled'}>Remove</button></div>
      <input type="file" id="bgFile" accept="image/*,video/*" hidden></div>`;
  }).join('');
  return rows + `<div class="grid2"><button class="btn" id="aCopy">Copy times</button><button class="btn" id="aRen">Rename session</button><button class="btn" id="aClr">Clear session</button><button class="btn danger" id="aDel">Delete session</button></div>`;
}
$('#bSet').onclick = () => {
  sheet('Settings', settingsBody(), (h) => {
    h.onchange = (e) => {
      const k = e.target.dataset.k; if (!k) return;
      const opt = ROWS.find((r) => r[2] === k)[3].find(([v]) => String(v) === e.target.value);
      D.settings[k] = opt[0]; save(); applySettings();
      if (k === 'decimals') refreshData();
      if (k === 'inspection') { subEl.textContent = idleHint(); refreshInsp(); }
    };
    h.onclick = (e) => {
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

function applySettings() {
  const st = D.settings, r = document.documentElement;
  r.dataset.theme = st.dark ? 'dark' : 'light';
  root.dataset.scr = st.scrSize;
  r.style.setProperty('--dim', st.dim / 100);
  r.style.setProperty('--bgblur', st.blur + 'px');
  wake();
  if (Capacitor.isNativePlatform()) {
    StatusBar.hide().catch(() => {});
    StatusBar.setStyle({ style: st.dark ? Style.Dark : Style.Light }).catch(() => {});
    if (Capacitor.getPlatform() === 'android') StatusBar.setBackgroundColor({ color: st.dark ? '#0a0e17' : '#eef3f8' }).catch(() => {});
  }
}

let bgUrl = '';
async function loadBg() {
  const el = $('#bg');
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  bgUrl = ''; el.innerHTML = '';
  let b = null;
  try { b = await kvGet('bg'); } catch {}
  bgName = b ? b.name : '';
  document.documentElement.classList.toggle('has-bg', !!b);
  if (!b) return;
  bgUrl = URL.createObjectURL(b.blob);
  el.innerHTML = (b.type || '').startsWith('video')
    ? `<video src="${bgUrl}" autoplay muted loop playsinline></video><div class="dim"></div>`
    : `<img src="${bgUrl}" alt=""><div class="dim"></div>`;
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
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { wake(); if (Capacitor.isNativePlatform()) StatusBar.hide().catch(() => {}); } else saveNow();
});

App.addListener('backButton', () => {
  if (zoomOpen()) closeZoom();
  else if (sheetOpen()) closeSheet();
  else if (S.selMode) { S.sel.clear(); S.selMode = false; renderSolves(); }
  else if (S.view === 'solves') showView('timer');
  else App.exitApp();
}).catch(() => {});

let rz = 0;
new ResizeObserver(() => {
  clearTimeout(rz);
  rz = setTimeout(() => { if (S.view === 'timer' && Math.abs($('#chart').clientWidth - chartW) > 1) refreshChart(); }, 120);
}).observe($('.chartbox'));

/* ---------- boot ---------- */
ensureSession(D.event);
applySettings();
loadBg();
timeEl.textContent = fmt(0, dec());
subEl.textContent = idleHint();
buildStats();
refreshInsp();
refreshData();
refreshChart(true);
loadScramble();
