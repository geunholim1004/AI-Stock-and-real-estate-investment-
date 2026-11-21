/* ===== 실거래 분석 ===== */
Modules.trades = (() => {
  let data = [], source = '', isSample = false, last = null;

  function toDate(s) {
    s = String(s).trim().replace(/[./]/g, '-');
    if (/^\d{8}$/.test(s)) s = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
    const d = new Date(s + 'T00:00:00');
    return isNaN(d) ? null : d;
  }
  function parse(text) {
    const t = parseCSV(text);
    const hi = t.findIndex(r => r.some(c => c.includes('단지')) && r.some(c => c.includes('면적')));
    if (hi < 0) throw new Error('헤더(단지명, 전용면적 열)를 찾지 못했습니다.');
    const h = t[hi];
    const col = (...keys) => h.findIndex(c => keys.some(k => c.replace(/\s/g, '').includes(k)));
    const cName = col('단지'), cArea = col('전용면적', '면적'), cFloor = col('층');
    const cYM = col('계약년월'), cDay = h.findIndex(c => c.replace(/\s/g, '') === '계약일');
    const cDate = cYM >= 0 ? -1 : col('계약일', '계약일자', '날짜', '거래일');
    const cPrice = col('거래금액', '보증금', '금액');
    const cRent = col('월세');
    const cCancel = col('해제사유');
    const cType = col('유형', '구분', '전월세구분');
    if (cPrice < 0) throw new Error('거래금액(만원) 열이 필요합니다.');
    const out = []; let skipped = 0;
    t.slice(hi + 1).forEach(r => {
      if (cCancel >= 0 && r[cCancel] && r[cCancel] !== '-' && r[cCancel] !== '') { skipped++; return; }
      let d;
      if (cYM >= 0) { const ym = String(r[cYM]); const dd = String(r[cDay] ?? '1').padStart(2, '0'); d = toDate(`${ym.slice(0, 4)}-${ym.slice(4, 6)}-${dd}`); }
      else d = toDate(r[cDate]);
      const price = parseFloat(String(r[cPrice]).replace(/[,\s]/g, ''));
      const area = parseFloat(r[cArea]);
      if (!d || !isFinite(price) || !isFinite(area)) { skipped++; return; }
      out.push({ d, name: r[cName] || '(미상)', area, floor: cFloor >= 0 ? r[cFloor] : '', price, rent: cRent >= 0 ? parseFloat(String(r[cRent]).replace(/,/g, '')) || 0 : 0, type: cType >= 0 ? r[cType] : '' });
    });
    return { rows: out.sort((a, b) => a.d - b.d), skipped };
  }
  function sample() {
    const r = rng(42), lines = ['계약일,단지명,전용면적,층,거래금액'];
    const cx = [{ n: '합성단지 가', a: [59.9, 84.9], p: 98000 }, { n: '합성단지 나', a: [84.9, 114.8], p: 132000 }];
    const end = new Date(2026, 9, 31);
    cx.forEach(c => {
      let lvl = 1;
      for (let m = 60; m >= 0; m--) {
        lvl *= 1 + (m > 40 ? .006 : m > 24 ? -.004 : .004) + gauss(r) * .006;
        const k = Math.floor(r() * 5);
        for (let i = 0; i < k; i++) {
          const d = new Date(end.getFullYear(), end.getMonth() - m, 1 + Math.floor(r() * 27));
          const a = c.a[Math.floor(r() * c.a.length)];
          const pr = Math.round(c.p * lvl * (a / 84.9) * (1 + gauss(r) * .03) / 100) * 100;
          lines.push(`${ds(d)},${c.n},${a},${2 + Math.floor(r() * 20)},${pr}`);
        }
      }
    });
    return lines.join('\n');
  }
  const AREAS = [['all', '전체'], ['s', '60㎡ 이하'], ['m', '60~85㎡'], ['l', '85~102㎡'], ['xl', '102㎡ 초과']];
  function inArea(a, k) { return k === 'all' || (k === 's' && a <= 60) || (k === 'm' && a > 60 && a <= 85) || (k === 'l' && a > 85 && a <= 102) || (k === 'xl' && a > 102); }
  function renderFilters() {
    const names = [...new Set(data.map(d => d.name))];
    const prev = { c: val('tr_cx'), a: val('tr_area'), p: val('tr_period') };
    renderForm('trades-filter', [
      { id: 'tr_cx', label: '단지', value: names.includes(prev.c) ? prev.c : 'all', options: [['all', `전체 (${names.length})`], ...names.map(n => [n, n])], full: true },
      { id: 'tr_area', label: '전용면적', value: prev.a || 'all', options: AREAS },
      { id: 'tr_period', label: '기간', value: prev.p || 'all', options: [['all', '전체'], ['60', '최근 5년'], ['36', '최근 3년'], ['12', '최근 1년'], ['2', '최근 2개월']] },
    ]);
  }
  const ds = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ym = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  function compute() {
    if (!data.length) { kpis('trades-kpis', [{ k: '상태', v: '데이터 없음', s: 'CSV를 불러오세요' }]); return; }
    const cx = val('tr_cx') || 'all', ar = val('tr_area') || 'all', per = val('tr_period') || 'all';
    const maxD = data[data.length - 1].d;
    const from = per === 'all' ? new Date(0) : new Date(maxD.getFullYear(), maxD.getMonth() - (+per) + 1, 1);
    const f = data.filter(d => (cx === 'all' || d.name === cx) && inArea(d.area, ar) && d.d >= from);
    if (!f.length) { kpis('trades-kpis', [{ k: '결과', v: '0건', s: '필터 조건에 맞는 거래가 없습니다' }]); return; }
    const lastD = f[f.length - 1].d;
    const cut12 = new Date(lastD.getFullYear() - 1, lastD.getMonth(), lastD.getDate());
    const cut24 = new Date(lastD.getFullYear() - 2, lastD.getMonth(), lastD.getDate());
    const l12 = f.filter(d => d.d > cut12), p12 = f.filter(d => d.d <= cut12 && d.d > cut24);
    const m12 = median(l12.map(d => d.price)), mp12 = median(p12.map(d => d.price));
    const peak = f.reduce((a, b) => b.price > a.price ? b : a);
    const recent = f[f.length - 1];
    const ppm = median(l12.map(d => d.price / d.area));
    const cut5 = new Date(lastD.getFullYear() - 5, lastD.getMonth(), lastD.getDate());
    const fromPeak = recent.price / peak.price - 1;
    kpis('trades-kpis', [
      { k: '거래 건수 (필터)', v: f.length.toLocaleString() + '건', s: `최근 5년 ${f.filter(d => d.d > cut5).length}건` },
      { k: '최근 12개월 중위가', v: man(m12), s: `${l12.length}건 기준` },
      { k: '전년 대비 (중위가)', v: pct(m12 / mp12 - 1), cls: m12 >= mp12 ? 'good' : 'bad', s: `직전 12개월 ${man(mp12)}` },
      { k: '㎡당 중위가 (12M)', v: man(ppm, 0), s: `평당 ${man(ppm * 3.3058)}` },
      { k: '최고가', v: man(peak.price), s: `${ds(peak.d)} · ${peak.area}㎡` },
      { k: '최근 거래 vs 최고가', v: pct(fromPeak), cls: fromPeak < -.15 ? 'warn' : '', s: `${ds(recent.d)} ${man(recent.price)}` },
    ]);
    if (new Set(f.map(d => d.name)).size > 1 || ar === 'all') $('#trades-kpis').insertAdjacentHTML('beforeend', '<div class="note warn" style="grid-column:1/-1">여러 단지·면적이 섞여 있으면 중위가·최고가 비교가 왜곡됩니다. 단지와 면적을 하나로 좁혀 보세요.</div>');
    const months = {}; f.forEach(d => (months[ym(d.d)] ||= []).push(d.price));
    const keys = Object.keys(months).sort();
    drawChart('trades-chart', {
      type: 'scatter',
      data: { datasets: [
        { type: 'line', label: '월별 중위가', data: keys.map(k => ({ x: new Date(k + '-15').getTime(), y: median(months[k]) / 10000 })), borderColor: PALETTE[2], backgroundColor: 'transparent', pointRadius: 0, tension: .2, borderWidth: 2 },
        { label: '개별 거래', data: f.map(d => ({ x: d.d.getTime(), y: d.price / 10000, d })), backgroundColor: PALETTE[0] + '88', pointRadius: 3 },
      ] },
      options: { scales: { x: { type: 'linear', ticks: { callback: v => ym(new Date(v)) } }, y: { title: { display: true, text: '억원' } } },
        plugins: { tooltip: { callbacks: { label: c => c.raw.d ? `${c.raw.d.name} ${c.raw.d.area}㎡ ${c.raw.d.floor}층 · ${man(c.raw.d.price)} (${ds(c.raw.d.d)})` : `중위 ${c.parsed.y.toFixed(2)}억` } } } }
    });
    drawChart('trades-vol', {
      type: 'bar', data: { labels: keys, datasets: [{ label: '거래량', data: keys.map(k => months[k].length), backgroundColor: PALETTE[1] }] },
      options: { plugins: { legend: { display: false } } }
    });
    $('#trades-table').innerHTML = `<table><thead><tr><th class="l">계약일</th><th class="l">단지</th><th>전용(㎡)</th><th>층</th><th>금액</th><th>㎡당</th></tr></thead><tbody>${f.slice(-200).reverse().map(d => `<tr><td class="l">${ds(d.d)}</td><td class="l">${d.name}</td><td>${d.area}</td><td>${d.floor}</td><td>${man(d.price)}${d.rent ? ` / ${d.rent}` : ''}</td><td>${man(d.price / d.area, 0)}</td></tr>`).join('')}</tbody></table>`;
    last = { cx, n: f.length, m12, fromPeak };
  }
  function load(text, sampleFlag, name) {
    try {
      const r = parse(text); data = r.rows; isSample = sampleFlag; source = name || '';
      $('#trades-badge').innerHTML = isSample ? '<span class="tag na">합성 샘플 — 실제 거래 아님</span>' : `<span class="tag ok">${data.length.toLocaleString()}건 로드${r.skipped ? ` · ${r.skipped}건 제외(해제/오류)` : ''}</span>`;
      renderFilters(); compute();
    } catch (e) { toast(e.message); }
  }
  function init() {
    $('#trades-file').onchange = e => readFile(e.target, (t, n) => { $('#trades-csv').value = t.length < 200000 ? t : ''; load(t, false, n); });
    $('#trades-sample').onclick = () => { const s = sample(); $('#trades-csv').value = s; load(s, true); };
    $('#trades-run').onclick = () => load($('#trades-csv').value, false);
    bindAuto('tab-trades', compute);
    const s = sample(); $('#trades-csv').value = s; load(s, true);
  }
  function summary() { return last ? `${last.cx === 'all' ? '전체 단지' : last.cx} · ${last.n}건 · 12M 중위 ${man(last.m12)} · 최고가 대비 ${pct(last.fromPeak)}${isSample ? ' (합성 샘플)' : ''}` : ''; }
  function getState() { return { csv: $('#trades-csv').value.length < 300000 ? $('#trades-csv').value : '', isSample, f: { c: val('tr_cx'), a: val('tr_area'), p: val('tr_period') } }; }
  function setState(s) { if (s.csv) { $('#trades-csv').value = s.csv; load(s.csv, s.isSample); } if (s.f) { restoreInputs({ tr_cx: s.f.c, tr_area: s.f.a, tr_period: s.f.p }); compute(); } }
  return { title: '실거래 분석', init, compute, summary, getState, setState };
})();
