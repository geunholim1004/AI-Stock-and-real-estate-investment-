/* ===== 채권 계산기 ===== */
Modules.bond = (() => {
  const F = [
    { id: 'bd_mode', label: '계산 방향', value: 'y2p', options: [['y2p', 'YTM → 가격'], ['p2y', '가격 → YTM']], full: true },
    { id: 'bd_face', label: '액면가', value: 10000, unit: '원' },
    { id: 'bd_coupon', label: '표면금리', value: 1.5, unit: '%' },
    { id: 'bd_years', label: '잔존만기', value: 7, unit: '년' },
    { id: 'bd_freq', label: '이자지급', value: 4, options: [[1, '연 1회'], [2, '연 2회'], [4, '연 4회(3개월)'], [12, '월 1회']] },
    { id: 'bd_ytm', label: '시장수익률(YTM)', value: 3.2, unit: '%' },
    { id: 'bd_price', label: '매수가격', value: 9000, unit: '원' },
    { id: 'bd_tax', label: '이자소득세율', value: 15.4, unit: '%', help: '지방세 포함. 매매차익은 개인 비과세 가정' },
    { id: 'bd_hold', label: '보유 1년 후 금리 변화', value: 0, unit: '%p', help: '1년 총수익 근사 계산용' },
  ];
  function flows(face, c, years, f) {
    const n = Math.max(1, Math.round(years * f)), cp = face * c / f, out = [];
    for (let k = 1; k <= n; k++) out.push({ t: k / f, cf: cp + (k === n ? face : 0), cp, k });
    return out;
  }
  function price(fl, y, f) { return fl.reduce((s, q) => s + q.cf / Math.pow(1 + y / f, q.k), 0); }
  function solveY(fl, P, f, cfKey) {
    let lo = -0.05, hi = 1;
    const g = y => fl.reduce((s, q) => s + (cfKey ? cfKey(q) : q.cf) / Math.pow(1 + y / f, q.k), 0) - P;
    for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; (g(m) > 0 ? lo = m : hi = m); }
    return (lo + hi) / 2;
  }
  let last = null;
  function compute() {
    const mode = val('bd_mode'), face = num('bd_face'), c = num('bd_coupon') / 100, yrs = num('bd_years'), f = +val('bd_freq'), tax = num('bd_tax') / 100;
    $$('[data-for=bd_ytm]').forEach(e => e.style.opacity = mode === 'y2p' ? 1 : .45);
    $$('[data-for=bd_price]').forEach(e => e.style.opacity = mode === 'p2y' ? 1 : .45);
    const fl = flows(face, c, yrs, f);
    let y, P;
    if (mode === 'y2p') { y = num('bd_ytm') / 100; P = price(fl, y, f); }
    else { P = num('bd_price'); y = solveY(fl, P, f); }
    const mac = fl.reduce((s, q) => s + q.t * q.cf / Math.pow(1 + y / f, q.k), 0) / P;
    const mod = mac / (1 + y / f);
    const h = 0.0001, Pu = price(fl, y + h, f), Pd = price(fl, y - h, f);
    const conv = (Pu + Pd - 2 * P) / (P * h * h);
    const dv01 = (Pd - Pu) / 2;
    const yAfter = solveY(fl, P, f, q => q.cp * (1 - tax) + (q.cf - q.cp));
    const taxEq = yAfter / (1 - tax);
    const dy = num('bd_hold') / 100;
    const carry = y, ret1 = carry - mod * dy + .5 * conv * dy * dy;
    kpis('bond-kpis', [
      { k: mode === 'y2p' ? '가격' : 'YTM', v: mode === 'y2p' ? won(P) : pct(y, 3), s: mode === 'y2p' ? `액면 대비 ${pct(P / face, 2)}` : `가격 ${won(P)}` },
      { k: '맥컬리 듀레이션', v: fx(mac) + '년' },
      { k: '수정 듀레이션', v: fx(mod), s: '금리 1%p ↑ 시 ≈ −' + fx(mod) + '%' },
      { k: '볼록성', v: fx(conv, 1) },
      { k: 'DV01 (액면당)', v: fx(dv01, 2) + '원', s: '1bp 변화 시 가격 변화' },
      { k: '세후 수익률', v: pct(yAfter, 3), cls: 'good', s: '이표에만 과세' },
      { k: '세전환산 수익률', v: pct(taxEq, 3), s: '예금과 비교할 때 기준' },
      { k: '1년 총수익(근사)', v: pct(ret1, 2), cls: ret1 >= 0 ? '' : 'bad', s: `금리 ${dy >= 0 ? '+' : ''}${(dy * 100).toFixed(2)}%p 가정` },
    ]);
    const shocks = [-200, -100, -50, 50, 100, 200];
    $('#bond-scen').innerHTML = `<table><thead><tr><th>금리 변화</th><th>실제 가격변화</th><th>듀레이션 근사</th><th>+볼록성</th></tr></thead><tbody>${shocks.map(bp => { const d = bp / 10000, a = price(fl, y + d, f) / P - 1, d1 = -mod * d, d2 = d1 + .5 * conv * d * d; return `<tr><td>${bp > 0 ? '+' : ''}${bp}bp</td><td class="${sign(a)}">${pct(a, 2)}</td><td>${pct(d1, 2)}</td><td>${pct(d2, 2)}</td></tr>`; }).join('')}</tbody></table>`;
    const ys = []; for (let i = 0; i <= 40; i++) ys.push(Math.max(0, y * 2.2) * i / 40 + 0.0001);
    drawChart('bond-chart', {
      type: 'line',
      data: { labels: ys.map(v => (v * 100).toFixed(2)), datasets: [
        { label: '실제 가격', data: ys.map(v => price(fl, v, f)), borderColor: PALETTE[0], pointRadius: 0 },
        { label: '듀레이션 접선', data: ys.map(v => P * (1 - mod * (v - y))), borderColor: PALETTE[2], borderDash: [5, 4], pointRadius: 0 },
      ] },
      options: { scales: { x: { title: { display: true, text: 'YTM %' }, ticks: { maxTicksLimit: 8 } }, y: { title: { display: true, text: '가격(원)' } } } }
    });
    last = { y, P, mod, yAfter, taxEq, c, yrs };
  }
  function init() { renderForm('bond-form', F); bindAuto('tab-bond', compute); }
  function summary() { return last ? `표면 ${pct(last.c, 2)} · 잔존 ${last.yrs}년 · YTM ${pct(last.y, 3)} · 가격 ${won(last.P)}\n수정듀레이션 ${fx(last.mod)} · 세후 ${pct(last.yAfter, 2)} · 세전환산 ${pct(last.taxEq, 2)}` : ''; }
  return { title: '채권', init, compute, summary };
})();
