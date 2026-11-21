/* ===== 주식 가치평가 ===== */
Modules.stock = (() => {
  const F = [
    { id: 'st_name', label: '종목 메모', value: 0, unit: '코드', help: '선택 입력 (예: 005930)' },
    { id: 'st_price', label: '현재 주가', value: 60000, unit: '원' },
    { id: 'st_shares', label: '발행주식수(자사주 제외)', value: 10000, unit: '만주' },
    { sep: '2단계 DCF' },
    { id: 'st_fcf', label: '기준 FCF', value: 5000, unit: '억원' },
    { id: 'st_g1', label: '1–5년 성장률', value: 8, unit: '%' },
    { id: 'st_g2', label: '6–10년 성장률', value: 4, unit: '%' },
    { id: 'st_tg', label: '영구성장률', value: 2, unit: '%' },
    { id: 'st_wacc', label: '할인율(WACC)', value: 9, unit: '%' },
    { id: 'st_netcash', label: '순현금(−순부채)', value: 3000, unit: '억원' },
    { sep: 'S-RIM (잔여이익)' },
    { id: 'sr_equity', label: '지배주주 자본', value: 50000, unit: '억원' },
    { id: 'sr_roe', label: '예상 ROE', value: 11, unit: '%', help: '최근 3년 가중평균 또는 컨센서스' },
    { id: 'sr_k', label: '요구수익률', value: 8.5, unit: '%', help: 'BBB− 5년 회사채 수익률 등을 사용' },
  ];
  function dcf(x, wacc, tg) {
    let f = x.fcf, pv = 0; const proj = [];
    for (let t = 1; t <= 10; t++) {
      f *= 1 + (t <= 5 ? x.g1 : x.g2);
      const d = f / Math.pow(1 + wacc, t); pv += d; proj.push({ t, f, d });
    }
    if (wacc <= tg) return { ps: NaN, proj };
    const tv = f * (1 + tg) / (wacc - tg), pvtv = tv / Math.pow(1 + wacc, 10);
    const eq = pv + pvtv + x.netcash;
    return { ps: eq * 1e8 / (x.shares * 1e4), proj, pv, pvtv, eq, tvShare: pvtv / (pv + pvtv) };
  }
  function srim(B, roe, k, w) { return B + B * (roe - k) * w / (1 + k - w); }
  let last = null;
  function compute() {
    const x = { price: num('st_price'), shares: num('st_shares'), fcf: num('st_fcf'), g1: num('st_g1') / 100, g2: num('st_g2') / 100, tg: num('st_tg') / 100, wacc: num('st_wacc') / 100, netcash: num('st_netcash') };
    const B = num('sr_equity'), roe = num('sr_roe') / 100, k = num('sr_k') / 100;
    const d = dcf(x, x.wacc, x.tg);
    const per = v => v * 1e8 / (x.shares * 1e4);
    const s = [1, .9, .8].map(w => per(srim(B, roe, k, w)));
    const up = v => v / x.price - 1;
    kpis('stock-kpis', [
      { k: 'DCF 주당가치', v: won(d.ps), cls: up(d.ps) > 0 ? 'good' : 'bad', s: `현재가 대비 ${pct(up(d.ps))}` },
      { k: '터미널가치 비중', v: pct(d.tvShare), cls: d.tvShare > .75 ? 'warn' : '', s: '75%↑면 가정 민감도 큼' },
      { k: 'S-RIM (초과이익 지속)', v: won(s[0]), s: `현재가 대비 ${pct(up(s[0]))}` },
      { k: 'S-RIM (10%씩 감소)', v: won(s[1]), s: `현재가 대비 ${pct(up(s[1]))}` },
      { k: 'S-RIM (20%씩 감소)', v: won(s[2]), s: `현재가 대비 ${pct(up(s[2]))}`, cls: x.price < s[2] ? 'good' : '' },
      { k: '현재 PBR / 시가총액', v: fx(x.price * x.shares * 1e4 / (B * 1e8)) + '배', s: `시총 ${(x.price * x.shares / 1e4).toLocaleString('ko-KR', { maximumFractionDigits: 0 })}억원` },
      { k: '현재가 내재 ROE', v: pct(k + (x.price * x.shares * 1e4 / (B * 1e8) - 1) * k), s: 'S-RIM(w=1) 역산' },
    ]);
    const ws = [-2, -1, 0, 1, 2].map(a => x.wacc + a / 100), gs = [-1, -.5, 0, .5, 1].map(a => x.tg + a / 100);
    $('#stock-sens').innerHTML = `<table class="heat"><thead><tr><th>WACC \\ g</th>${gs.map(g => `<th>${pct(g)}</th>`).join('')}</tr></thead><tbody>${ws.map(w => `<tr><th>${pct(w)}</th>${gs.map(g => { const v = dcf(x, w, g).ps; const u = up(v); const a = clamp(u / .5, -1, 1); return `<td style="background:${a >= 0 ? `rgba(47,191,113,${.1 + a * .45})` : `rgba(242,85,90,${.1 - a * .45})`}">${isFinite(v) ? Math.round(v).toLocaleString() : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
    const lab = ['S-RIM 20%↓', 'S-RIM 10%↓', 'S-RIM 지속', 'DCF'], vals = [s[2], s[1], s[0], d.ps];
    drawChart('stock-chart', {
      type: 'bar',
      data: { labels: lab, datasets: [
        { label: '적정가', data: vals, backgroundColor: [PALETTE[1], PALETTE[1], PALETTE[1], PALETTE[0]] },
        { label: '현재가', type: 'line', data: lab.map(() => x.price), borderColor: PALETTE[3], borderDash: [6, 4], pointRadius: 0 },
      ] },
      options: { scales: { y: { beginAtZero: true } } }
    });
    last = { x, d, s };
  }
  function init() {
    renderForm('stock-form', F);
    const el = $('#st_name'); el.type = 'text'; el.value = ''; el.placeholder = '종목명/코드';
    bindAuto('tab-stock', compute);
  }
  function summary() { return last ? `${val('st_name') || '종목'} 현재가 ${won(last.x.price)}\nDCF ${won(last.d.ps)} · S-RIM ${won(last.s[2])}~${won(last.s[0])}` : ''; }
  return { title: '주식 가치평가', init, compute, summary };
})();
