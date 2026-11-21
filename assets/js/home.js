/* ===== 대시보드 ===== */
Modules.home = (() => {
  const MODS = [
    ['apt', '🏢', '아파트 투자분석', '갭·월세·실거주별 실투자금, 현금흐름, IRR 시나리오와 금리×가격 민감도', '아실 갭투자 · 리치고 투자점수'],
    ['region', '🗺️', '지역 상대매력도', 'ver1.0 합성점수를 가중치·방향 조절형으로 확장, CSV로 내 데이터 투입', 'ver1.0 상대매력도 · 부동산지인 시장강도'],
    ['trades', '📈', '실거래 분석', '국토부 CSV 그대로 투입 → 월별 중위가, 거래량, 최고가 대비 위치', '호갱노노 시세차트 · 아실 최고가'],
    ['auction', '⚖️', '경공매 수익', '입찰가 사다리, 목표 ROI 최대 입찰가 역산, 권리분석 체크리스트', '법원경매·온비드 물건 검토 흐름'],
    ['bond', '🏦', '채권', '가격↔YTM, 듀레이션·볼록성, 저쿠폰 절세(세후·세전환산 수익률)', '증권사 채권 계산기'],
    ['stock', '📊', '주식 가치평가', '2단계 DCF + S-RIM 3구간, WACC×성장률 민감도', 'S-RIM 실무 공식 · DCF 모델'],
    ['portfolio', '🧭', '자산배분 시뮬', '올웨더·바벨·60/40 프리셋, 상관 반영 몬테카를로, 목표 달성확률', 'Portfolio Visualizer'],
    ['stress', '🌪️', '스트레스 테스트', '가격·금리·역전세 동시 충격 → 순자산·LTV·필요 현금', 'ver1.0 하방위험 · 은행 스트레스 테스트'],
    ['journal', '📓', '투자 저널', '시나리오 스냅샷 저장·불러오기, 판단 근거 메모, JSON 백업', '투자 일지 습관화'],
  ];
  const STATUS = [
    ['아파트·경공매·채권 계산', 'ok', '결정적 계산 — 입력이 같으면 결과가 같음'],
    ['주식 DCF / S-RIM', 'exp', '공식은 표준, 결과는 성장률·할인율 가정에 크게 의존'],
    ['지역 상대매력도 가중치', 'exp', '팩터·가중치 표본 외 검증 전 — 순위만 참고'],
    ['자산배분 기대수익·상관', 'exp', '가정값. 과거 데이터로 직접 보정 필요'],
    ['미래 하락확률 예측', 'na', 'ver1.0 원칙 유지 — 검증 통과 전까지 표시하지 않음'],
  ];
  function render() {
    const n = Modules.journal.count ? Modules.journal.count() : 0;
    const recent = Modules.journal.recent ? Modules.journal.recent() : [];
    $('#tab-home').innerHTML = `
    <div class="hero"><h2>하나의 화면에서 부동산부터 채권까지, 숫자로 판단합니다</h2>
      <p>ver1.0의 원칙(검증된 계산 · 과거 데이터 · 검증되지 않은 예측을 분리)을 그대로 이어받고, 국내 부동산 앱과 해외 포트폴리오 도구의 핵심 기능을 개인 투자 워크플로에 맞게 재구성했습니다. 모든 계산은 브라우저 안에서만 실행됩니다.</p>
      <div class="btn-row mt"><button class="btn" data-go="apt">아파트 분석 시작</button><button class="btn ghost" data-go="auction">경매 물건 계산</button><button class="btn ghost" data-go="portfolio">자산배분 시뮬</button></div></div>
    <div class="grid g3">${MODS.map(m => `<div class="card mod-card" data-go="${m[0]}"><div class="ico">${m[1]}</div><h4>${m[2]}</h4><p>${m[3]}</p><div class="bm">벤치마크: ${m[4]}</div></div>`).join('')}</div>
    <div class="grid g2 mt">
      <div class="card"><h3>검증 상태</h3><table><tbody>${STATUS.map(s => `<tr><td class="l">${s[0]}</td><td class="l"><span class="tag ${s[1]}">${{ ok: '확정', exp: '실험/가정', na: '비공개' }[s[1]]}</span></td><td class="l muted" style="white-space:normal">${s[2]}</td></tr>`).join('')}</tbody></table></div>
      <div class="card"><h3>최근 저널 <span class="muted" style="font-weight:400;font-size:12px">${n}건</span></h3>${recent.length ? recent.map(r => `<div style="padding:7px 0;border-bottom:1px dashed var(--line)"><b style="font-size:13px">${r.title}</b> <span class="muted" style="font-size:11.5px">${new Date(r.at).toLocaleDateString('ko-KR')}</span><div class="muted" style="font-size:12px;white-space:pre-wrap">${String(r.summary).replace(/</g, '&lt;').slice(0, 140)}</div></div>`).join('') : '<div class="muted">저장된 시나리오가 없습니다.</div>'}<div class="btn-row mt"><button class="btn ghost sm" data-go="journal">저널 열기</button></div></div>
    </div>
    <div class="card mt"><h3>벤치마킹 정리</h3><div class="tbl-wrap"><table><thead><tr><th class="l">참고 서비스</th><th class="l">가져온 아이디어</th><th class="l">이 사이트에서의 구현</th></tr></thead><tbody>
      <tr><td class="l">ver1.0 (내 사이트)</td><td class="l">상대매력도 합성점수, 하방위험 백분위, 검증 전 예측 비공개 원칙</td><td class="l">가중치·방향 조절형 매력도, 스트레스 테스트, 검증 상태 배지</td></tr>
      <tr><td class="l">아실</td><td class="l">갭투자·전세가율, 최고가 대비, 여러 단지 비교</td><td class="l">갭/전세가율 지표, 최고가 대비 현재 위치, 단지 필터</td></tr>
      <tr><td class="l">호갱노노</td><td class="l">단지별 실거래 시세 차트</td><td class="l">실거래 산점도 + 월별 중위가 선</td></tr>
      <tr><td class="l">리치고 · 부동산지인</td><td class="l">지역/단지 투자점수, 수요·공급 강도</td><td class="l">팩터 기반 점수 + 공급부담 팩터</td></tr>
      <tr><td class="l">법원경매 · 온비드</td><td class="l">감정가·최저가·권리관계</td><td class="l">입찰가 사다리, 최대 입찰가 역산, 권리 체크리스트</td></tr>
      <tr><td class="l">Portfolio Visualizer</td><td class="l">자산배분 백테스트·몬테카를로</td><td class="l">상관 반영 몬테카를로, P10–P90 밴드, 목표확률</td></tr>
    </tbody></table></div></div>`;
  }
  return { title: '대시보드', init: render, compute: render, refresh: render };
})();
