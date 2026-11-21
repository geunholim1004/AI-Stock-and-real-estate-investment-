/* ===== 아파트 투자분석 ===== */
Modules.apt = (() => {
  const F = [
    { sep: '매입' },
    { id: 'apt_price', label: '매매가', value: 90000, unit: '만원' },
    { id: 'apt_mode', label: '운용 방식', value: 'jeonse', options: [['jeonse', '전세 끼고(갭)'], ['monthly', '월세 임대'], ['live', '실거주']] },
    { id: 'apt_deposit', label: '임차 보증금', value: 58000, unit: '만원' },
    { id: 'apt_rent', label: '월세', value: 0, unit: '만원' },
    { id: 'apt_imputed', label: '실거주 시 절감 임차료', value: 250, unit: '만원/월', help: '실거주 모드에서만 사용(기회비용)' },
    { id: 'apt_acq', label: '취득세+부대비용', value: 3.5, unit: '%', help: '주택 수·가격·조정지역에 따라 상이' },
    { sep: '대출' },
    { id: 'apt_loan', label: '대출금', value: 0, unit: '만원' },
    { id: 'apt_rate', label: '대출금리', value: 4.2, unit: '%' },
    { id: 'apt_term', label: '대출기간', value: 30, unit: '년' },
    { id: 'apt_repay', label: '상환방식', value: 'amort', options: [['amort', '원리금균등'], ['bullet', '만기일시(이자만)']] },
    { sep: '보유·매도' },
    { id: 'apt_hold', label: '연 보유비용', value: 300, unit: '만원', help: '보유세·수선·공실 등' },
    { id: 'apt_years', label: '보유기간', value: 5, unit: '년', step: 1 },
    { id: 'apt_dep_g', label: '보증금·월세 연상승', value: 2, unit: '%' },
    { id: 'apt_g_bear', label: '비관 연 가격변화', value: -2, unit: '%' },
    { id: 'apt_g_base', label: '기준 연 가격변화', value: 2, unit: '%' },
    { id: 'apt_g_bull', label: '낙관 연 가격변화', value: 5, unit: '%' },
    { id: 'apt_sell', label: '매도비용', value: 0.5, unit: '%' },
    { id: 'apt_cgt', label: '양도차익 실효세율', value: 0, unit: '%', help: '비과세·중과 여부는 세무 확인' },
  ];

  function model(p, g, rate) {
    const N = Math.max(1, Math.round(p.years));
    const deposit0 = p.mode === 'live' ? 0 : p.deposit;
    const rent0 = p.mode === 'monthly' ? p.rent : p.mode === 'live' ? p.imputed : 0;
    const acqCost = p.price * p.acq;
    const equity0 = p.price + acqCost - p.loan - deposit0;
    const sched = loanYears(p.loan, rate, p.term, p.repay, N);
    const cfs = [-equity0], equityPath = [p.price - p.loan - deposit0];
    let dep = deposit0;
    for (let y = 1; y <= N; y++) {
      const rentY = rent0 * 12 * Math.pow(1 + p.depG, y - 1);
      const newDep = deposit0 * Math.pow(1 + p.depG, y);
      const depInflow = y < N ? newDep - dep : 0; // 갱신 증액분은 현금 유입
      if (y < N) dep = newDep;
      const s = sched[y - 1];
      let cf = rentY - s.interest - s.principal - p.hold + depInflow;
      const priceY = p.price * Math.pow(1 + g, y);
      if (y === N) {
        const sellCost = priceY * p.sell;
        const gain = priceY - p.price - acqCost - sellCost;
        const tax = Math.max(0, gain) * p.cgt;
        cf += priceY - sellCost - tax - s.balance - dep;
      }
      cfs.push(cf);
      equityPath.push(priceY - s.balance - dep);
    }
    const r = equity0 > 0 ? irr(cfs) : NaN;
    const profit = cfs.reduce((a, b) => a + b, 0);
    return { cfs, irr: r, profit, equity0, equityPath, sched, multiple: equity0 > 0 ? (profit + equity0) / equity0 : NaN };
  }

  function params() {
    return {
      price: num('apt_price'), mode: val('apt_mode'), deposit: num('apt_deposit'), rent: num('apt_rent'), imputed: num('apt_imputed'),
      acq: num('apt_acq') / 100, loan: num('apt_loan'), rate: num('apt_rate') / 100, term: num('apt_term'), repay: val('apt_repay'),
      hold: num('apt_hold'), years: num('apt_years'), depG: num('apt_dep_g') / 100, sell: num('apt_sell') / 100, cgt: num('apt_cgt') / 100,
      g: { bear: num('apt_g_bear') / 100, base: num('apt_g_base') / 100, bull: num('apt_g_bull') / 100 }
    };
  }

  let last = null;
  function compute() {
    const p = params();
    $$('[data-for=apt_deposit]').forEach(e => e.style.opacity = p.mode === 'live' ? .4 : 1);
    $$('[data-for=apt_rent]').forEach(e => e.style.opacity = p.mode === 'monthly' ? 1 : .4);
    $$('[data-for=apt_imputed]').forEach(e => e.style.opacity = p.mode === 'live' ? 1 : .4);
    const dep = p.mode === 'live' ? 0 : p.deposit;
    const base = model(p, p.g.base, p.rate);
    const s1 = base.sched[0] || { interest: 0, principal: 0 };
    const rentY = (p.mode === 'monthly' ? p.rent : p.mode === 'live' ? p.imputed : 0) * 12;
    const cf1 = rentY - s1.interest - s1.principal - p.hold;
    const jr = p.price ? p.deposit / p.price : NaN;
    const leverage = p.price ? (p.loan + dep) / p.price : NaN;
    const grossYield = p.mode === 'monthly' && p.price - dep > 0 ? rentY / (p.price - dep) : NaN;
    const noiYield = p.price ? (rentY - p.hold) / p.price : NaN;
    kpis('apt-kpis', [
      { k: '실투자금 (자기자본)', v: man(base.equity0), s: `취득비용 ${man(p.price * p.acq)} 포함`, cls: base.equity0 <= 0 ? 'warn' : '' },
      { k: p.mode === 'jeonse' ? '전세가율' : 'LTV', v: p.mode === 'jeonse' ? pct(jr) : pct(p.loan / p.price), s: p.mode === 'jeonse' ? `갭 ${man(p.price - p.deposit)}` : '' },
      { k: '(대출+보증금)/매매가', v: pct(leverage), s: '80%↑ 하락기 위험 구간', cls: leverage > .8 ? 'bad' : leverage > .7 ? 'warn' : 'good' },
      { k: '1년차 연 현금흐름', v: man(cf1), s: `이자 ${man(s1.interest)} · 원금 ${man(s1.principal)}`, cls: cf1 < 0 ? 'bad' : 'good' },
      { k: p.mode === 'monthly' ? '임대수익률(표면)' : '순영업수익률', v: p.mode === 'monthly' ? pct(grossYield, 2) : pct(noiYield, 2), s: p.mode === 'monthly' ? '연월세/(매매가−보증금)' : '(임대수입−보유비)/매매가' },
      { k: '기준 시나리오 IRR', v: pct(base.irr), s: `${p.years}년 보유 · 지분배수 ${fx(base.multiple)}x`, cls: base.irr > 0 ? 'good' : 'bad' },
    ]);
    const w = [];
    if (base.equity0 <= 0) w.push(`<div class="note warn">실투자금이 0 이하(무피/플피)라 IRR을 정의할 수 없습니다. 이 경우 역전세·하락 시 추가 현금 필요액을 스트레스 테스트 탭에서 확인하세요.</div>`);
    if (p.mode === 'jeonse' && jr > .8) w.push(`<div class="note bad">전세가율 ${pct(jr)} — 매매가가 ${pct(1 - jr)}만 하락해도 보증금 반환 재원이 부족해질 수 있는 구간입니다.</div>`);
    $('#apt-warn').innerHTML = w.join('');

    const scen = [['비관', p.g.bear], ['기준', p.g.base], ['낙관', p.g.bull]].map(([n, g]) => ({ n, g, r: model(p, g, p.rate) }));
    $('#apt-scen').innerHTML = `<table><thead><tr><th class="l">시나리오</th><th>연 가격변화</th><th>매도가</th><th>총 순이익</th><th>IRR</th><th>지분배수</th></tr></thead><tbody>${scen.map(s => `<tr><td class="l">${s.n}</td><td>${pct(s.g)}</td><td>${man(p.price * Math.pow(1 + s.g, Math.round(p.years)))}</td><td class="${sign(s.r.profit)}">${man(s.r.profit)}</td><td class="${sign(s.r.irr)}">${pct(s.r.irr)}</td><td>${fx(s.r.multiple)}x</td></tr>`).join('')}</tbody></table>`;

    const labels = Array.from({ length: Math.round(p.years) + 1 }, (_, i) => i + '년');
    drawChart('apt-chart', {
      type: 'line',
      data: { labels, datasets: scen.map((s, i) => ({ label: s.n, data: s.r.equityPath.map(v => v / 10000), borderColor: [PALETTE[3], PALETTE[0], PALETTE[1]][i], backgroundColor: 'transparent', tension: .25, pointRadius: 2 })) },
      options: { plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.parsed.y.toFixed(2)}억` } } }, scales: { y: { title: { display: true, text: '순자산(억원) = 시세 − 대출잔액 − 보증금' } } } }
    });

    const gs = [-4, -2, 0, 2, 4, 6].map(x => x / 100);
    const rs = [2, 3, 4, 5, 6, 7].map(x => x / 100);
    const cell = v => {
      if (!isFinite(v)) return `<td class="muted">—</td>`;
      const a = clamp(v / .15, -1, 1);
      const bg = a >= 0 ? `rgba(47,191,113,${.12 + a * .45})` : `rgba(242,85,90,${.12 - a * .45})`;
      return `<td style="background:${bg}">${pct(v)}</td>`;
    };
    $('#apt-sens').innerHTML = `<table class="heat"><thead><tr><th>금리 \\ 가격</th>${gs.map(g => `<th>${pct(g, 0)}</th>`).join('')}</tr></thead><tbody>${rs.map(r => `<tr><th>${pct(r, 0)}</th>${gs.map(g => cell(model(p, g, r).irr)).join('')}</tr>`).join('')}</tbody></table>${p.loan ? '' : '<div class="note">대출금이 0이면 금리 축은 결과에 영향을 주지 않습니다.</div>'}`;
    last = { p, base, scen };
  }

  function summary() {
    if (!last) return '';
    const { p, base, scen } = last;
    return `매매가 ${man(p.price)} · ${{ jeonse: '갭', monthly: '월세', live: '실거주' }[p.mode]} · 실투자 ${man(base.equity0)}\nIRR 비관/기준/낙관: ${scen.map(s => pct(s.r.irr)).join(' / ')}`;
  }
  function init() { renderForm('apt-form', F); bindAuto('tab-apt', compute); }
  return { title: '아파트 투자분석', init, compute, summary };
})();
