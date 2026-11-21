/* ===== 자산배분 시뮬레이터 ===== */
Modules.portfolio = (() => {
  const A = [
    { n: '국내주식', mu: 6.0, sd: 19 },
    { n: '선진국주식', mu: 7.0, sd: 16 },
    { n: '장기국채', mu: 3.8, sd: 12 },
    { n: '중기채·회사채', mu: 4.0, sd: 5.5 },
    { n: '금', mu: 4.5, sd: 15 },
    { n: '현금성', mu: 2.8, sd: 0.8 },
  ];
  const C0 = [
    [1, .70, -.10, .20, .05, 0],
    [.70, 1, -.15, .25, .05, 0],
    [-.10, -.15, 1, .60, .20, .10],
    [.20, .25, .60, 1, .15, .15],
    [.05, .05, .20, .15, 1, 0],
    [0, 0, .10, .15, 0, 1],
  ];
  const PRESETS = {
    '올웨더형(근사)': [10, 20, 40, 15, 15, 0],
    '60/40': [20, 40, 20, 20, 0, 0],
    '바벨형': [5, 10, 0, 30, 0, 55],
    '공격형': [35, 50, 0, 5, 10, 0],
  };
  let w = [...PRESETS['올웨더형(근사)']], mu = A.map(a => a.mu), sd = A.map(a => a.sd), C = C0.map(r => [...r]);
  const F = [
    { id: 'pf_init', label: '초기 자산', value: 50000, unit: '만원' },
    { id: 'pf_monthly', label: '월 추가 납입', value: 200, unit: '만원' },
    { id: 'pf_years', label: '기간', value: 20, unit: '년', step: 1 },
    { id: 'pf_target', label: '목표 금액', value: 200000, unit: '만원' },
    { id: 'pf_infl', label: '물가상승률', value: 2.2, unit: '%' },
    { id: 'pf_rf', label: '무위험수익률', value: 2.8, unit: '%' },
    { id: 'pf_sims', label: '시뮬레이션 횟수', value: 3000, options: [[1000, '1,000'], [3000, '3,000'], [10000, '10,000']] },
    { id: 'pf_fee', label: '연 비용(보수)', value: 0.2, unit: '%' },
  ];
  function renderAssets() {
    $('#pf-assets').innerHTML = `<thead><tr><th class="l">자산</th><th>비중%</th><th>기대수익%</th><th>변동성%</th></tr></thead><tbody>${A.map((a, i) => `<tr><td class="l">${a.n}</td><td><input type="number" data-w="${i}" value="${w[i]}" step="1"></td><td><input type="number" data-mu="${i}" value="${mu[i]}" step="0.1"></td><td><input type="number" data-sd="${i}" value="${sd[i]}" step="0.1"></td></tr>`).join('')}</tbody>`;
    $('#pf-corr').innerHTML = `<thead><tr><th></th>${A.map(a => `<th>${a.n}</th>`).join('')}</tr></thead><tbody>${A.map((a, i) => `<tr><th class="l">${a.n}</th>${A.map((_, j) => `<td>${i === j ? '1' : `<input type="number" step="0.05" min="-1" max="1" data-c="${i},${j}" value="${C[i][j]}" style="width:62px;text-align:center">`}</td>`).join('')}</tr>`).join('')}</tbody>`;
  }
  function chol(M) {
    const n = M.length, L = M.map(() => Array(n).fill(0));
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      let s = M[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) { if (s <= 1e-10) return null; L[i][j] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
    }
    return L;
  }
  function stats() {
    const tot = w.reduce((s, x) => s + x, 0) || 1, ww = w.map(x => x / tot);
    const m = ww.reduce((s, x, i) => s + x * mu[i] / 100, 0);
    let v = 0; for (let i = 0; i < A.length; i++) for (let j = 0; j < A.length; j++) v += ww[i] * ww[j] * sd[i] / 100 * sd[j] / 100 * C[i][j];
    return { ww, tot, m, s: Math.sqrt(Math.max(0, v)) };
  }
  function quick() {
    const st = stats();
    $('#pf-sum').innerHTML = `비중 합계 <b>${st.tot.toFixed(0)}%</b>${Math.abs(st.tot - 100) > .5 ? ' — 계산 시 100%로 정규화합니다' : ''} · 기대수익(산술) <b>${pct(st.m, 2)}</b> · 변동성 <b>${pct(st.s, 2)}</b> · 기하 근사 ${pct(st.m - st.s * st.s / 2, 2)}`;
  }
  let last = null;
  function run() {
    quick();
    const st = stats();
    const cov = A.map((_, i) => A.map((_, j) => sd[i] / 100 * sd[j] / 100 * C[i][j]));
    const L = chol(cov);
    if (!L) { toast('상관계수 행렬이 양의 정부호가 아닙니다. 값을 조정하세요.'); return; }
    const N = +val('pf_sims'), Y = Math.max(1, Math.round(num('pf_years'))), init = num('pf_init'), mon = num('pf_monthly') * 12;
    const fee = num('pf_fee') / 100, infl = num('pf_infl') / 100, rf = num('pf_rf') / 100, target = num('pf_target');
    const r = rng(20261122), paths = Array.from({ length: Y + 1 }, () => new Float64Array(N)), mdd = new Float64Array(N);
    for (let s = 0; s < N; s++) {
      let v = init, peakIdx = 1, idx = 1, dd = 0; paths[0][s] = v;
      for (let y = 1; y <= Y; y++) {
        const z = A.map(() => gauss(r));
        let rp = 0;
        for (let i = 0; i < A.length; i++) { let e = 0; for (let k = 0; k <= i; k++) e += L[i][k] * z[k]; rp += st.ww[i] * Math.max(-0.95, mu[i] / 100 + e); }
        rp -= fee;
        idx *= 1 + rp; peakIdx = Math.max(peakIdx, idx); dd = Math.min(dd, idx / peakIdx - 1);
        v = v * (1 + rp) + mon;
        paths[y][s] = v;
      }
      mdd[s] = dd;
    }
    const pcs = [.1, .25, .5, .75, .9];
    const band = paths.map(a => { const so = Array.from(a).sort((x, y) => x - y); return pcs.map(q => quantile(so, q)); });
    const fin = Array.from(paths[Y]).sort((a, b) => a - b), defl = Math.pow(1 + infl, Y);
    const prob = fin.filter(x => x >= target).length / N;
    const md = Array.from(mdd).sort((a, b) => a - b);
    const contrib = init + mon * Y;
    kpis('pf-kpis', [
      { k: '기대수익 / 변동성', v: `${pct(st.m, 1)} / ${pct(st.s, 1)}`, s: `비용 차감 전 · 샤프 ${fx((st.m - rf) / st.s)}` },
      { k: `${Y}년 후 중앙값`, v: man(band[Y][2]), s: `실질 ${man(band[Y][2] / defl)} · 원금 ${man(contrib)}` },
      { k: '하위 10% (P10)', v: man(band[Y][0]), cls: band[Y][0] < contrib ? 'warn' : '', s: `실질 ${man(band[Y][0] / defl)}` },
      { k: '상위 10% (P90)', v: man(band[Y][4]), s: `실질 ${man(band[Y][4] / defl)}` },
      { k: `목표 ${man(target)} 달성확률`, v: pct(prob, 0), cls: prob >= .7 ? 'good' : prob >= .4 ? 'warn' : 'bad', s: '명목 기준' },
      { k: '최대낙폭 중앙값', v: pct(quantile(md, .5)), s: `최악 5%: ${pct(quantile(md, .05))} (연 단위)` },
    ]);
    const labels = band.map((_, i) => i + '년');
    const ds = (q, lbl, fill, col) => ({ label: lbl, data: band.map(b => b[q] / 10000), borderColor: col, backgroundColor: col + '33', fill, pointRadius: 0, tension: .2, borderWidth: q === 2 ? 2.5 : 1 });
    drawChart('pf-chart', {
      type: 'line',
      data: { labels, datasets: [ds(0, 'P10', false, PALETTE[3]), ds(1, 'P25', '-1', PALETTE[0]), ds(2, '중앙값', false, PALETTE[1]), ds(3, 'P75', '-2', PALETTE[0]), ds(4, 'P90', '-1', PALETTE[2]),
        { label: '목표', data: labels.map(() => target / 10000), borderColor: PALETTE[4], borderDash: [6, 4], pointRadius: 0, fill: false }] },
      options: { scales: { y: { title: { display: true, text: '억원(명목)' } } }, plugins: { tooltip: { mode: 'index', intersect: false, callbacks: { label: c => `${c.dataset.label}: ${c.parsed.y.toFixed(2)}억` } } } }
    });
    last = { st, Y, med: band[Y][2], prob, target };
  }
  function init() {
    renderForm('portfolio-form', F);
    $('#pf-presets').innerHTML = Object.keys(PRESETS).map(k => `<button class="btn ghost sm" data-p="${k}">${k}</button>`).join('');
    $('#pf-presets').onclick = e => { const k = e.target.dataset.p; if (!k) return; w = [...PRESETS[k]]; renderAssets(); run(); };
    renderAssets();
    $('#pf-assets').addEventListener('input', e => {
      const t = e.target, v = parseFloat(t.value) || 0;
      if (t.dataset.w) w[+t.dataset.w] = v; if (t.dataset.mu) mu[+t.dataset.mu] = v; if (t.dataset.sd) sd[+t.dataset.sd] = v;
      quick();
    });
    $('#pf-corr').addEventListener('change', e => {
      const t = e.target; if (!t.dataset.c) return;
      const [i, j] = t.dataset.c.split(',').map(Number), v = clamp(parseFloat(t.value) || 0, -1, 1);
      C[i][j] = C[j][i] = v; renderAssets(); quick();
    });
    $('#pf-run').onclick = run;
  }
  function compute() { run(); }
  function summary() { return last ? `비중 ${A.map((a, i) => `${a.n} ${w[i]}`).join(', ')}\n기대 ${pct(last.st.m)} / 변동성 ${pct(last.st.s)} · ${last.Y}년 중앙값 ${man(last.med)} · 목표달성 ${pct(last.prob, 0)}` : ''; }
  function getState() { return { inputs: captureInputs('portfolio'), w, mu, sd, C }; }
  function setState(s) { w = s.w; mu = s.mu; sd = s.sd; C = s.C; renderAssets(); restoreInputs(s.inputs); run(); }
  return { title: '자산배분 시뮬', init, compute, summary, getState, setState };
})();
