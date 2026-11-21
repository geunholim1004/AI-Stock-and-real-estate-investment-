/* ===== 경공매 수익 분석 ===== */
Modules.auction = (() => {
  const F = [
    { sep: '물건·입찰' },
    { id: 'au_appr', label: '감정가', value: 50000, unit: '만원' },
    { id: 'au_bid', label: '입찰가', value: 37500, unit: '만원' },
    { id: 'au_sale', label: '예상 매도가(시세)', value: 48000, unit: '만원', help: '실거래 탭 중위가로 근거 확보 권장' },
    { id: 'au_assume', label: '인수 금액', value: 0, unit: '만원', help: '선순위 임차보증금 등 낙찰자 부담분' },
    { sep: '부대비용' },
    { id: 'au_acq', label: '취득세·등기', value: 1.5, unit: '%', help: '주택 수·지역별 상이' },
    { id: 'au_legal', label: '법무·기타', value: 200, unit: '만원' },
    { id: 'au_evict', label: '명도비', value: 300, unit: '만원' },
    { id: 'au_repair', label: '수리비', value: 500, unit: '만원' },
    { sep: '자금·보유' },
    { id: 'au_ltv', label: '경락잔금대출', value: 70, unit: '% 낙찰가' },
    { id: 'au_rate', label: '대출금리', value: 5.0, unit: '%' },
    { id: 'au_months', label: '보유기간', value: 12, unit: '개월', step: 1 },
    { id: 'au_rent', label: '보유 중 월세', value: 0, unit: '만원' },
    { id: 'au_sellc', label: '매도비용', value: 0.6, unit: '%' },
    { id: 'au_cgt', label: '양도세 실효세율', value: 0, unit: '%', help: '단기보유 중과 가능 — 세무 확인' },
    { id: 'au_target', label: '목표 ROI(자기자본)', value: 20, unit: '%' },
  ];
  const CHECKS = [
    { t: '말소기준권리보다 앞선 전입 임차인(대항력) 존재', w: 3 },
    { t: '대항력 임차인이 배당요구 안 함 / 전액 배당 불확실', w: 3 },
    { t: '유치권 신고 있음', w: 3 },
    { t: '법정지상권 성립 여지 (토지·건물 소유자 상이)', w: 3 },
    { t: '말소되지 않는 선순위 가등기·가처분·예고등기', w: 3 },
    { t: '대지권 미등기 또는 토지별도등기', w: 2 },
    { t: '위반건축물 등재', w: 2 },
    { t: '관리비 장기 체납 (공용부분 인수)', w: 1 },
    { t: '점유자 명도 난이도 높음 / 연락 불가', w: 1 },
    { t: '재매각 사건 (전 낙찰자 대금 미납)', w: 1 },
    { t: '시세 근거 부족 (실거래 희소·특수 물건)', w: 1 },
  ];
  let checked = [];

  function p() {
    return { appr: num('au_appr'), bid: num('au_bid'), sale: num('au_sale'), assume: num('au_assume'), acq: num('au_acq') / 100, legal: num('au_legal'), evict: num('au_evict'), repair: num('au_repair'), ltv: num('au_ltv') / 100, rate: num('au_rate') / 100, months: Math.max(1, num('au_months')), rent: num('au_rent'), sellc: num('au_sellc') / 100, cgt: num('au_cgt') / 100, target: num('au_target') / 100 };
  }
  function calc(x, bid) {
    const loan = bid * x.ltv, acq = bid * x.acq;
    const cost = bid + acq + x.legal + x.evict + x.repair + x.assume;
    const interest = loan * x.rate * x.months / 12;
    const equity = cost - loan;
    const saleNet = x.sale * (1 - x.sellc);
    const pre = saleNet - cost - interest + x.rent * x.months;
    const taxBase = saleNet - cost; // 이자는 양도 필요경비 아님(단순화)
    const tax = Math.max(0, taxBase) * x.cgt;
    const profit = pre - tax;
    const roi = equity > 0 ? profit / equity : NaN;
    const ann = isFinite(roi) && roi > -1 ? Math.pow(1 + roi, 12 / x.months) - 1 : NaN;
    return { loan, acq, cost, interest, equity, profit, tax, roi, ann };
  }
  function maxBid(x) {
    let lo = 0, hi = x.sale * 1.2;
    const f = b => calc(x, b).roi - x.target;
    if (!(f(lo + 1) > 0)) return NaN;
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; (f(m) > 0 ? lo = m : hi = m); }
    return lo;
  }
  function compute() {
    const x = p(), r = calc(x, x.bid), mb = maxBid(x);
    kpis('auction-kpis', [
      { k: '낙찰가율 (감정가 대비)', v: pct(x.bid / x.appr), s: `시세 대비 ${pct(x.bid / x.sale)}` },
      { k: '총 투입비용', v: man(r.cost), s: `부대비용 ${man(r.cost - x.bid)}` },
      { k: '실투자금', v: man(r.equity), s: `대출 ${man(r.loan)}` },
      { k: '보유 이자', v: man(r.interest), s: `${x.months}개월` },
      { k: '세후 순이익', v: man(r.profit), cls: r.profit > 0 ? 'good' : 'bad', s: `세금 ${man(r.tax)}` },
      { k: 'ROI (자기자본)', v: pct(r.roi), cls: r.roi >= x.target ? 'good' : r.roi > 0 ? 'warn' : 'bad', s: `연환산 ${pct(r.ann)}` },
      { k: `목표 ROI ${pct(x.target, 0)} 최대 입찰가`, v: man(mb), s: isFinite(mb) ? `감정가의 ${pct(mb / x.appr)}` : '목표 달성 불가' },
      { k: '안전마진 (시세−총비용)', v: man(x.sale - r.cost), cls: x.sale - r.cost > 0 ? '' : 'bad', s: pct((x.sale - r.cost) / x.sale) },
    ]);
    const steps = []; for (let k = 50; k <= 100; k += 5) steps.push(k / 100);
    $('#auction-ladder').innerHTML = `<table><thead><tr><th>감정가%</th><th>입찰가</th><th>순이익</th><th>ROI</th><th>연환산</th></tr></thead><tbody>${steps.map(s => { const b = x.appr * s, c = calc(x, b); return `<tr${Math.abs(b - x.bid) < x.appr * .025 ? ' style="outline:1px solid var(--accent)"' : ''}><td>${(s * 100).toFixed(0)}%</td><td>${man(b)}</td><td class="${sign(c.profit)}">${man(c.profit)}</td><td class="${c.roi >= x.target ? 'pos' : c.roi < 0 ? 'neg' : ''}">${pct(c.roi)}</td><td>${pct(c.ann)}</td></tr>`; }).join('')}</tbody></table>`;
    const pts = []; for (let k = 40; k <= 110; k += 2) { const b = x.appr * k / 100; pts.push({ x: k, y: calc(x, b).roi * 100 }); }
    drawChart('auction-chart', {
      type: 'line',
      data: { datasets: [
        { label: 'ROI(%)', data: pts, borderColor: PALETTE[0], pointRadius: 0, tension: .2 },
        { label: '목표 ROI', data: pts.map(q => ({ x: q.x, y: x.target * 100 })), borderColor: PALETTE[2], borderDash: [5, 5], pointRadius: 0 },
        { label: '현재 입찰', data: [{ x: x.bid / x.appr * 100, y: r.roi * 100 }], type: 'scatter', backgroundColor: PALETTE[3], pointRadius: 6 },
      ] },
      options: { scales: { x: { type: 'linear', title: { display: true, text: '입찰가 (감정가 대비 %)' } }, y: { title: { display: true, text: 'ROI %' } } } }
    });
    renderRisk();
  }
  function renderRisk() {
    const score = CHECKS.reduce((s, c, i) => s + (checked[i] ? c.w : 0), 0);
    const fatal = CHECKS.some((c, i) => checked[i] && c.w === 3);
    const lvl = fatal ? ['높음', 'var(--bad)', '인수 권리 가능성 — 원문 확인 및 전문가 검토 필수'] : score >= 3 ? ['주의', 'var(--warn)', '추가 비용·지연 요인을 입찰가에 반영하세요'] : ['낮음', 'var(--good)', '체크된 치명 리스크 없음 (체크리스트 기준)'];
    $('#auction-risk').innerHTML = `<div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><b style="color:${lvl[1]}">권리 리스크: ${lvl[0]}</b><span class="muted">점수 ${score}</span></div><div class="meter"><div style="width:${Math.min(100, score / 12 * 100)}%;background:${lvl[1]}"></div></div><div class="help muted" style="font-size:11.5px;margin:6px 0 8px">${lvl[2]}</div>`;
  }
  function init() {
    renderForm('auction-form', F);
    checked = CHECKS.map(() => false);
    $('#auction-check').innerHTML = CHECKS.map((c, i) => `<label><input type="checkbox" id="au_ck${i}"><span>${c.t}</span><span class="w">${c.w === 3 ? '치명' : c.w === 2 ? '중요' : '일반'}</span></label>`).join('');
    $('#auction-check').addEventListener('change', e => { const i = +e.target.id.replace('au_ck', ''); checked[i] = e.target.checked; renderRisk(); });
    bindAuto('tab-auction', compute);
  }
  function summary() {
    const x = p(), r = calc(x, x.bid);
    return `감정가 ${man(x.appr)} · 입찰 ${man(x.bid)}(${pct(x.bid / x.appr, 0)}) · ROI ${pct(r.roi)} · 순이익 ${man(r.profit)}\n체크된 리스크 ${checked.filter(Boolean).length}건`;
  }
  function setState(s) { restoreInputs(s); checked = CHECKS.map((_, i) => !!s['au_ck' + i]); compute(); }
  return { title: '경공매 수익', init, compute, summary, setState };
})();
