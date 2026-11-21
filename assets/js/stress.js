/* ===== 스트레스 테스트 ===== */
Modules.stress = (() => {
  const TYPES = ['부동산', '주식', '채권', '금', '현금'];
  let rows = [
    { name: '예시 아파트', type: '부동산', value: 90000, debt: 30000, deposit: 0, dur: 0 },
    { name: '예시 임대주택(전세)', type: '부동산', value: 45000, debt: 0, deposit: 33000, dur: 0 },
    { name: '국내·해외 주식', type: '주식', value: 20000, debt: 0, deposit: 0, dur: 0 },
    { name: '장기국채 ETF', type: '채권', value: 15000, debt: 0, deposit: 0, dur: 15 },
    { name: '금', type: '금', value: 5000, debt: 0, deposit: 0, dur: 0 },
    { name: '예금·MMF', type: '현금', value: 12000, debt: 0, deposit: 0, dur: 0 },
  ];
  const F = [
    { id: 'ss_re', label: '부동산 가격', value: -20, unit: '%' },
    { id: 'ss_eq', label: '주식', value: -30, unit: '%' },
    { id: 'ss_gold', label: '금', value: 5, unit: '%' },
    { id: 'ss_rate', label: '시장금리 변화', value: 2, unit: '%p', help: '채권 가격(듀레이션)과 변동금리 이자에 반영' },
    { id: 'ss_jeonse', label: '전세가 변화', value: -15, unit: '%', help: '음수면 역전세 반환금 발생' },
    { id: 'ss_float', label: '대출 중 변동금리 비중', value: 60, unit: '%' },
    { id: 'ss_loanrate', label: '현재 대출금리', value: 4.2, unit: '%' },
  ];
  const PRESETS = {
    '완만한 조정': { ss_re: -10, ss_eq: -15, ss_gold: 5, ss_rate: .5, ss_jeonse: -5 },
    '금리 급등형': { ss_re: -20, ss_eq: -25, ss_gold: -5, ss_rate: 2.5, ss_jeonse: -15 },
    '신용위기형': { ss_re: -25, ss_eq: -45, ss_gold: 15, ss_rate: -1.5, ss_jeonse: -20 },
  };
  function renderTable() {
    $('#st-table').innerHTML = `<thead><tr><th class="l">자산명</th><th class="l">유형</th><th>평가액(만원)</th><th>담보대출</th><th>받은 보증금</th><th>듀레이션</th><th></th></tr></thead><tbody>${rows.map((r, i) => `<tr>
      <td><input class="l" data-i="${i}" data-k="name" value="${r.name.replace(/"/g, '&quot;')}"></td>
      <td><select data-i="${i}" data-k="type">${TYPES.map(t => `<option${t === r.type ? ' selected' : ''}>${t}</option>`).join('')}</select></td>
      <td><input type="number" data-i="${i}" data-k="value" value="${r.value}"></td>
      <td><input type="number" data-i="${i}" data-k="debt" value="${r.debt}"></td>
      <td><input type="number" data-i="${i}" data-k="deposit" value="${r.deposit}"></td>
      <td><input type="number" data-i="${i}" data-k="dur" value="${r.dur}" ${r.type === '채권' ? '' : 'disabled style="opacity:.35"'}></td>
      <td><button class="btn ghost sm" data-del="${i}">✕</button></td></tr>`).join('')}</tbody>`;
  }
  let last = null;
  function compute() {
    const s = { re: num('ss_re') / 100, eq: num('ss_eq') / 100, gold: num('ss_gold') / 100, rate: num('ss_rate') / 100, jeonse: num('ss_jeonse') / 100, flt: num('ss_float') / 100, lr: num('ss_loanrate') / 100 };
    const shock = r => {
      if (r.type === '부동산') return s.re;
      if (r.type === '주식') return s.eq;
      if (r.type === '금') return s.gold;
      if (r.type === '채권') return -r.dur * s.rate + .5 * r.dur * r.dur * s.rate * s.rate * .9; // 볼록성 근사
      return 0;
    };
    const by = {}; TYPES.forEach(t => by[t] = [0, 0]);
    let A0 = 0, A1 = 0, D = 0, Dep = 0, needJ = 0; const ltvs = [];
    rows.forEach(r => {
      const v1 = r.value * (1 + shock(r));
      A0 += r.value; A1 += v1; D += r.debt; Dep += r.deposit;
      by[r.type][0] += r.value; by[r.type][1] += v1;
      if (r.deposit > 0 && s.jeonse < 0) needJ += r.deposit * -s.jeonse;
      if (r.type === '부동산' && r.value > 0) ltvs.push({ n: r.name, before: (r.debt + r.deposit) / r.value, after: (r.debt + r.deposit) / v1 });
    });
    const NW0 = A0 - D - Dep, NW1 = A1 - D - Dep;
    const intUp = D * s.flt * s.rate;
    const cash = by['현금'][1];
    const worst = ltvs.reduce((a, b) => (!a || b.after > a.after) ? b : a, null);
    kpis('st-kpis', [
      { k: '순자산 (전 → 후)', v: man(NW1), cls: NW1 < NW0 ? 'bad' : 'good', s: `${man(NW0)} → ${pct(NW1 / NW0 - 1)}` },
      { k: '총자산 감소', v: man(A1 - A0), cls: 'bad', s: pct(A1 / A0 - 1) },
      { k: '부채+보증금 / 총자산', v: pct((D + Dep) / A1), cls: (D + Dep) / A1 > .6 ? 'bad' : (D + Dep) / A1 > .45 ? 'warn' : '', s: `충격 전 ${pct((D + Dep) / A0)}` },
      { k: '연 이자 증가', v: man(intUp), cls: intUp > 0 ? 'warn' : 'good', s: `연 이자 ${man(D * s.lr)} → ${man(D * s.lr + intUp)}` },
      { k: '역전세 반환 필요액', v: man(needJ), cls: needJ > cash ? 'bad' : needJ > 0 ? 'warn' : '', s: `현금성 자산 ${man(cash)}` },
      { k: '최고 (대출+보증금)/시세', v: worst ? pct(worst.after) : '—', cls: worst && worst.after > .9 ? 'bad' : worst && worst.after > .75 ? 'warn' : '', s: worst ? worst.n : '' },
    ]);
    const w = [];
    if (needJ + intUp > cash) w.push(`<div class="note bad">역전세 반환금과 1년치 추가 이자(${man(needJ + intUp)})가 현금성 자산(${man(cash)})을 초과합니다. 유동성 확보 계획이 필요합니다.</div>`);
    ltvs.filter(l => l.after >= 1).forEach(l => w.push(`<div class="note bad">${l.n}: 충격 후 (대출+보증금)이 시세를 넘습니다(${pct(l.after)}) — 깡통 위험.</div>`));
    $('#st-warn').innerHTML = w.join('');
    drawChart('st-chart', {
      type: 'bar',
      data: { labels: TYPES, datasets: [{ label: '충격 전', data: TYPES.map(t => by[t][0] / 10000), backgroundColor: PALETTE[0] }, { label: '충격 후', data: TYPES.map(t => by[t][1] / 10000), backgroundColor: PALETTE[3] }] },
      options: { scales: { y: { title: { display: true, text: '억원' } } } }
    });
    last = { NW0, NW1, needJ, intUp };
  }
  function init() {
    renderForm('stress-form', F);
    $('#st-presets').innerHTML = Object.keys(PRESETS).map(k => `<button class="btn ghost sm" data-p="${k}">${k}</button>`).join('') + '<span class="tag exp">가정 시나리오</span>';
    $('#st-presets').onclick = e => { const k = e.target.dataset.p; if (!k) return; restoreInputs(PRESETS[k]); compute(); };
    renderTable();
    const tb = $('#st-table');
    tb.addEventListener('input', e => { const t = e.target, i = t.dataset.i; if (i === undefined) return; rows[i][t.dataset.k] = t.dataset.k === 'name' || t.dataset.k === 'type' ? t.value : parseFloat(t.value) || 0; compute(); });
    tb.addEventListener('change', e => { if (e.target.dataset.k === 'type') { rows[e.target.dataset.i].type = e.target.value; renderTable(); compute(); } });
    tb.addEventListener('click', e => { const d = e.target.dataset.del; if (d !== undefined) { rows.splice(+d, 1); renderTable(); compute(); } });
    $('#st-add').onclick = () => { rows.push({ name: '새 자산', type: '현금', value: 0, debt: 0, deposit: 0, dur: 0 }); renderTable(); };
    bindAuto('tab-stress', compute);
  }
  function summary() { return last ? `순자산 ${man(last.NW0)} → ${man(last.NW1)} (${pct(last.NW1 / last.NW0 - 1)})\n역전세 반환 ${man(last.needJ)} · 이자 증가 ${man(last.intUp)}/년` : ''; }
  function getState() { return { inputs: captureInputs('stress'), rows }; }
  function setState(s) { rows = s.rows || rows; renderTable(); restoreInputs(s.inputs); compute(); }
  return { title: '스트레스 테스트', init, compute, summary, getState, setState };
})();
