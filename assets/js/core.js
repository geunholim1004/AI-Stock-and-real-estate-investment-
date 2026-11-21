/* ===== Core utilities ===== */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const Modules = {};
const charts = {};

function num(id) {
  const el = document.getElementById(id);
  if (!el) return 0;
  const v = parseFloat(String(el.value).replace(/,/g, ''));
  return isFinite(v) ? v : 0;
}
function val(id) { const el = document.getElementById(id); return el ? el.value : ''; }

/* 만원 단위 금액 표기 */
function man(v, digits = 2) {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 10000) {
    let t = (a / 10000).toFixed(digits);
    t = t.replace(/\.?0+$/, '');
    return s + t + '억';
  }
  return s + Math.round(a).toLocaleString('ko-KR') + '만';
}
function won(v) { return isFinite(v) ? Math.round(v).toLocaleString('ko-KR') + '원' : '—'; }
function pct(v, d = 1) { return (v === null || !isFinite(v)) ? '—' : (v * 100).toFixed(d) + '%'; }
function fx(v, d = 2) { return isFinite(v) ? Number(v).toFixed(d) : '—'; }
function sign(v) { return v > 0 ? 'pos' : v < 0 ? 'neg' : ''; }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

/* ===== Form rendering ===== */
function renderForm(container, fields) {
  const box = typeof container === 'string' ? document.getElementById(container) : container;
  box.innerHTML = fields.map(f => {
    if (f.sep) return `<div class="form-sep">${f.sep}</div>`;
    const cls = 'field' + (f.full ? ' full' : '');
    let input;
    if (f.options) {
      input = `<select id="${f.id}">${f.options.map(o => `<option value="${o[0]}"${String(o[0]) === String(f.value) ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>`;
    } else {
      input = `<input id="${f.id}" type="number" inputmode="decimal" step="${f.step ?? 'any'}" value="${f.value}">`;
    }
    return `<div class="${cls}" data-for="${f.id}"><label for="${f.id}">${f.label}</label><div class="inwrap">${input}${f.unit ? `<span class="unit">${f.unit}</span>` : ''}</div>${f.help ? `<div class="help">${f.help}</div>` : ''}</div>`;
  }).join('');
}
function kpis(container, items) {
  document.getElementById(container).innerHTML = items.map(i =>
    `<div class="kpi ${i.cls || ''}"><div class="k">${i.k}</div><div class="v">${i.v}</div>${i.s ? `<div class="s">${i.s}</div>` : ''}</div>`).join('');
}
function bindAuto(sectionId, fn) {
  const sec = document.getElementById(sectionId);
  let t;
  sec.addEventListener('input', e => {
    if (e.target.matches('input[type=file], textarea, #jr-title')) return;
    clearTimeout(t); t = setTimeout(fn, 120);
  });
  sec.addEventListener('change', e => {
    if (e.target.matches('select')) { clearTimeout(t); t = setTimeout(fn, 50); }
  });
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800);
}

/* ===== Charts ===== */
function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
const PALETTE = ['#4f8cff', '#22c3a6', '#f5a524', '#f2555a', '#a78bfa', '#38bdf8', '#fb7185', '#84cc16'];
function drawChart(id, cfg) {
  const el = document.getElementById(id);
  if (!el || typeof Chart === 'undefined') return;
  if (charts[id]) charts[id].destroy();
  Chart.defaults.color = cssVar('--muted');
  Chart.defaults.borderColor = cssVar('--line');
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: { duration: 250 } }, cfg.options || {});
  charts[id] = new Chart(el, cfg);
}

/* ===== Finance math ===== */
function npv(rate, cfs) { return cfs.reduce((s, c, t) => s + c / Math.pow(1 + rate, t), 0); }
function irr(cfs) {
  if (!cfs.some(c => c < 0) || !cfs.some(c => c > 0)) return NaN;
  let lo = -0.99, hi = 10, flo = npv(lo, cfs), fhi = npv(hi, cfs);
  if (flo * fhi > 0) return NaN;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2, fm = npv(mid, cfs);
    if (Math.abs(fm) < 1e-9) return mid;
    if (flo * fm < 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
  }
  return (lo + hi) / 2;
}
/* yearly loan schedule: returns array of {interest, principal, balance} for years 1..N */
function loanYears(P, annualRate, termYears, type, years) {
  const out = []; let bal = P;
  const r = annualRate / 12, n = Math.max(1, Math.round(termYears * 12));
  const pay = r === 0 ? P / n : P * r / (1 - Math.pow(1 + r, -n));
  let m = 0;
  for (let y = 1; y <= years; y++) {
    let I = 0, Pr = 0;
    for (let k = 0; k < 12; k++) {
      m++;
      if (bal <= 0) break;
      const it = bal * r;
      if (type === 'bullet') {
        I += it;
        if (m === n) { Pr += bal; bal = 0; }
      } else {
        const pr = Math.min(bal, pay - it);
        I += it; Pr += pr; bal -= pr;
      }
    }
    out.push({ interest: I, principal: Pr, balance: Math.max(0, bal) });
  }
  return out;
}

/* ===== CSV ===== */
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',' || c === '\t') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some(x => x.trim() !== '')) rows.push(row.map(x => x.trim()));
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some(x => x.trim() !== '')) rows.push(row.map(x => x.trim()));
  return rows;
}
function readFile(input, cb) {
  const f = input.files[0]; if (!f) return;
  const tryRead = (enc) => {
    const r = new FileReader();
    r.onload = () => {
      const t = r.result;
      if (enc === 'utf-8' && t.includes('�')) return tryRead('euc-kr'); // 국토부 CSV는 EUC-KR인 경우가 많음
      cb(t, f.name);
    };
    r.readAsText(f, enc);
  };
  tryRead('utf-8');
  input.value = '';
}
function download(name, text, type = 'text/plain') {
  const blob = new Blob(['﻿' + text], { type: type + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function median(arr) {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function quantile(sorted, q) {
  if (!sorted.length) return NaN;
  const p = (sorted.length - 1) * q, b = Math.floor(p), r = p - b;
  return sorted[b + 1] !== undefined ? sorted[b] + r * (sorted[b + 1] - sorted[b]) : sorted[b];
}
function mean(a) { return a.reduce((s, x) => s + x, 0) / (a.length || 1); }
function stdev(a) { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); }

/* seeded RNG */
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/* ===== Storage ===== */
const Store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};

/* default state capture: all id'd inputs/selects in the section */
function captureInputs(tab) {
  const st = {};
  $$(`#tab-${tab} input[id], #tab-${tab} select[id], #tab-${tab} textarea[id]`).forEach(el => {
    if (el.type === 'file') return;
    st[el.id] = el.type === 'checkbox' ? el.checked : el.value;
  });
  return st;
}
function restoreInputs(st) {
  Object.entries(st || {}).forEach(([id, v]) => {
    const el = document.getElementById(id); if (!el) return;
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  });
}
