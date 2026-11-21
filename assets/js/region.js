/* ===== 지역 상대매력도 ===== */
Modules.region = (() => {
  const FACTORS = [
    { key: '추세괴리', label: '추세 괴리(%)', dir: -1, w: 30, help: '장기추세 대비 현재가 위치. 낮을수록 저평가' },
    { key: '모멘텀', label: '모멘텀(%)', dir: 1, w: 15 },
    { key: '거래량증가', label: '거래량 증가(%)', dir: 1, w: 15 },
    { key: '임대수익률', label: '임대수익률(%)', dir: 1, w: 15 },
    { key: '전세가율', label: '전세가율(%)', dir: 1, w: 10 },
    { key: '공급부담', label: '공급부담(%)', dir: -1, w: 5, help: '향후 입주물량/재고' },
    { key: '리스크', label: '리스크(0-100)', dir: -1, w: 10 },
  ];
  const HEAD = ['지역', ...FACTORS.map(f => f.key)];
  const SAMPLE = `지역,추세괴리,모멘텀,거래량증가,임대수익률,전세가율,공급부담,리스크
예시A구,-8.2,1.1,22,3.1,62,0.8,35
예시B구,12.5,3.4,40,2.2,48,0.5,62
예시C구,-3.0,-0.6,5,3.6,70,2.1,44
예시D구,4.1,2.0,18,2.8,55,1.0,50
예시E구,-12.4,-2.1,-10,4.2,74,3.5,58
예시F구,7.7,4.2,55,2.0,45,0.3,70
예시G구,-1.5,0.4,12,3.3,66,1.2,40
예시H구,0.8,1.5,30,2.9,58,0.9,46
예시I구,-6.6,0.2,-4,3.9,72,2.8,52
예시J구,15.0,5.0,62,1.8,42,0.6,78
예시K구,-4.4,1.8,25,3.0,64,1.5,38
예시L구,2.6,-1.2,-15,3.4,68,4.0,55`;
  let weights = FACTORS.map(f => ({ w: f.w, dir: f.dir }));
  let rows = [], isSample = true, last = null;

  function renderWeights() {
    $('#region-weights').innerHTML = FACTORS.map((f, i) => `
      <div class="wt-row" title="${f.help || ''}"><span>${f.label}</span>
      <input type="range" min="0" max="50" step="1" value="${weights[i].w}" data-wi="${i}">
      <select data-di="${i}"><option value="1"${weights[i].dir === 1 ? ' selected' : ''}>+</option><option value="-1"${weights[i].dir === -1 ? ' selected' : ''}>−</option></select>
      <span class="muted" id="rw-${i}"></span></div>`).join('');
    updateWLabels();
  }
  function updateWLabels() {
    const tot = weights.reduce((s, w) => s + w.w, 0) || 1;
    weights.forEach((w, i) => { const e = $('#rw-' + i); if (e) e.textContent = (w.w / tot * 100).toFixed(0) + '%'; });
  }
  function parse(text) {
    const t = parseCSV(text);
    if (t.length < 2) return [];
    const h = t[0].map(x => x.replace(/\s|\(.*\)/g, ''));
    const idx = HEAD.map(k => h.findIndex(x => x === k || x.includes(k)));
    if (idx[0] < 0) throw new Error('첫 줄에 "지역" 열이 필요합니다.');
    return t.slice(1).map(r => {
      const o = { name: r[idx[0]] };
      FACTORS.forEach((f, i) => { const j = idx[i + 1]; const v = j >= 0 ? parseFloat(String(r[j]).replace(/[,%]/g, '')) : NaN; o[f.key] = isFinite(v) ? v : NaN; });
      return o;
    }).filter(o => o.name);
  }
  function score() {
    const stats = FACTORS.map(f => {
      const xs = rows.map(r => r[f.key]).filter(isFinite);
      return { m: mean(xs), s: stdev(xs) || 1, n: xs.length };
    });
    rows.forEach(r => {
      let tot = 0, wsum = 0;
      FACTORS.forEach((f, i) => {
        const v = r[f.key]; if (!isFinite(v) || !weights[i].w || stats[i].n < 2) return;
        tot += weights[i].w * weights[i].dir * (v - stats[i].m) / stats[i].s; wsum += weights[i].w;
      });
      r.raw = wsum ? tot / wsum : NaN;
    });
    const sorted = rows.filter(r => isFinite(r.raw)).sort((a, b) => b.raw - a.raw);
    const n = sorted.length;
    sorted.forEach((r, i) => { r.rank = i + 1; r.score = n > 1 ? 100 * (n - 1 - i) / (n - 1) : 50; r.cls = r.rank <= Math.ceil(n * .2) ? '관심' : r.rank > n - Math.ceil(n * .2) ? '주의' : '중립'; });
    return sorted;
  }
  function compute() {
    updateWLabels();
    if (!rows.length) { $('#region-table').innerHTML = '<div class="muted">데이터를 입력하세요.</div>'; return; }
    const s = score(); last = s;
    $('#region-badge').innerHTML = isSample ? '<span class="tag na">예시 데이터 — 실제 통계 아님</span>' : `<span class="tag ok">사용자 데이터 ${rows.length}개 지역</span>`;
    const clsTag = c => c === '관심' ? 'ok' : c === '주의' ? 'na' : 'info';
    $('#region-table').innerHTML = `<table><thead><tr><th>순위</th><th class="l">지역</th><th class="l">상대점수</th>${FACTORS.map(f => `<th>${f.key}</th>`).join('')}<th>분류</th></tr></thead><tbody>${s.map(r => `<tr><td>${r.rank}</td><td class="l">${r.name}</td><td class="l bar-cell"><div class="bar" style="width:${r.score}%"></div><span>${r.score.toFixed(0)}</span></td>${FACTORS.map(f => `<td>${isFinite(r[f.key]) ? r[f.key] : '—'}</td>`).join('')}<td><span class="tag ${clsTag(r.cls)}">${r.cls}</span></td></tr>`).join('')}</tbody></table><div class="note">상대점수 0–100은 입력된 지역들 사이의 순위 백분위입니다. 상위권이라도 매수 신호가 아니며, 팩터 정의·가중치는 아직 표본 외 검증을 거치지 않았습니다.</div>`;
    drawChart('region-bar', {
      type: 'bar',
      data: { labels: s.map(r => r.name), datasets: [{ label: '상대점수', data: s.map(r => r.score), backgroundColor: s.map(r => r.cls === '관심' ? PALETTE[1] : r.cls === '주의' ? PALETTE[3] : PALETTE[0]) }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { min: 0, max: 100 } } }
    });
    drawChart('region-scatter', {
      type: 'scatter',
      data: { datasets: [{ label: '지역', data: s.filter(r => isFinite(r['전세가율']) && isFinite(r['추세괴리'])).map(r => ({ x: r['전세가율'], y: r['추세괴리'], name: r.name })), backgroundColor: PALETTE[0], pointRadius: 6 }] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${c.raw.name}: 전세가율 ${c.raw.x}%, 추세괴리 ${c.raw.y}%` } } }, scales: { x: { title: { display: true, text: '전세가율(%) → 갭 작음' } }, y: { title: { display: true, text: '추세괴리(%) ↓ 저평가' } } } }
    });
  }
  function load(text, sample) {
    try { rows = parse(text); isSample = !!sample; $('#region-csv').value = text; compute(); }
    catch (e) { toast(e.message); }
  }
  function init() {
    renderWeights();
    $('#region-weights').addEventListener('input', e => {
      if (e.target.dataset.wi !== undefined) { weights[+e.target.dataset.wi].w = +e.target.value; compute(); }
    });
    $('#region-weights').addEventListener('change', e => {
      if (e.target.dataset.di !== undefined) { weights[+e.target.dataset.di].dir = +e.target.value; compute(); }
    });
    $('#region-sample').onclick = () => load(SAMPLE, true);
    $('#region-template').onclick = () => download('region_template.csv', HEAD.join(',') + '\n', 'text/csv');
    $('#region-file').onchange = e => readFile(e.target, t => load(t, false));
    $('#region-run').onclick = () => load($('#region-csv').value, $('#region-csv').value.trim() === SAMPLE.trim());
    load(SAMPLE, true);
  }
  function summary() {
    if (!last) return '';
    return `가중치 ${FACTORS.map((f, i) => `${f.key}${weights[i].dir > 0 ? '+' : '−'}${weights[i].w}`).join(' ')}\n상위: ${last.slice(0, 3).map(r => r.name).join(', ')}${isSample ? ' (예시 데이터)' : ''}`;
  }
  function getState() { return { weights, csv: $('#region-csv').value, isSample }; }
  function setState(s) { if (s.weights) weights = s.weights; renderWeights(); load(s.csv || SAMPLE, s.isSample); }
  return { title: '지역 상대매력도', init, compute, summary, getState, setState };
})();
