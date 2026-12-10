# AI 통합 투자분석 Lab · ver2.0

부동산 · 경공매 · 채권 · 주식 · 자산배분을 한 곳에서 계산하고 검증하는 개인 투자분석 대시보드입니다.
[ver1.0 부동산 AI 투자 분석](https://edwardlim1004.github.io/realestate_AI_anysis_20260927/)의 원칙을 이어받고, 국내 부동산 앱과 해외 포트폴리오 도구의 핵심 기능을 벤치마킹했습니다.

## 설계 원칙 (ver1.0 계승)
- **확정 계산 / 과거 데이터 / 가정·예측을 분리**해 화면마다 배지(결정적 계산 · 가정 기반 · 비공개)로 표시
- 데이터가 없으면 만들어내지 않음 — 예시·합성 데이터는 항상 "실제 아님" 라벨
- 검증되지 않은 미래 하락확률은 표시하지 않음
- 모든 계산은 브라우저 안에서만 실행, 입력값은 서버로 전송되지 않음 (저널은 localStorage)

## 모듈
| 탭 | 기능 | 벤치마크 |
|---|---|---|
| 🏢 아파트 투자분석 | 갭·월세·실거주 모드, 실투자금, 현금흐름, 비관/기준/낙관 IRR, 금리×가격 민감도 | 아실 갭투자, 리치고 투자점수 |
| 🗺️ 지역 상대매력도 | 7개 팩터 z-점수 가중합, 가중치·방향 조절, CSV 투입, 갭 지도 | ver1.0 상대매력도, 부동산지인 |
| 📈 실거래 분석 | 국토부 실거래 CSV 직접 투입(EUC-KR·안내문 자동 처리, 해제거래 제외), 월별 중위가·거래량·최고가 대비 | 호갱노노, 아실 |
| ⚖️ 경공매 수익 | 입찰가 사다리, 목표 ROI 최대 입찰가 역산, 권리분석 체크리스트 | 법원경매정보, 온비드 |
| 🏦 채권 | 가격↔YTM, 듀레이션·볼록성·DV01, 금리 충격, 저쿠폰 절세(세후·세전환산 수익률) | 증권사 채권 계산기 |
| 📊 주식 가치평가 | 2단계 DCF, S-RIM 3구간, WACC×영구성장률 민감도, 내재 ROE | S-RIM, DCF |
| 🧭 자산배분 시뮬 | 올웨더·바벨·60/40 프리셋, 상관 반영 몬테카를로, P10–P90, 목표 달성확률, MDD | Portfolio Visualizer |
| 🌪️ 스트레스 테스트 | 가격·금리·역전세 동시 충격 → 순자산, (대출+보증금)/시세, 필요 현금 | ver1.0 하방위험 |
| 📓 투자 저널 | 시나리오 스냅샷 저장·불러오기, 메모, JSON 내보내기/가져오기 | — |

## 구조
```
index.html
assets/css/style.css
assets/js/core.js        공통 유틸(포맷, 폼, 차트, IRR, 대출, CSV, 저장)
assets/js/<module>.js    탭별 모듈
assets/js/main.js        라우터·부팅
```
외부 의존성: Chart.js 4 (jsDelivr CDN), Pretendard 폰트. 빌드 과정 없음.

## 배포 (GitHub Pages)
Settings → Pages → Source: `Deploy from a branch`, Branch: `main` / `(root)` → Save.
몇 분 뒤 `https://geunholim1004.github.io/AI-Stock-and-real-estate-investment-/` 에서 열립니다.

## 공공데이터 자동 수집 (GitHub Actions)
매일 08:30(KST)에 `.github/workflows/collect-public-data.yml`이 `scripts/collect_public_data.py`를 실행해 `data/`에 커밋합니다.

| 수집 대상 | 저장 위치 |
|---|---|
| 아파트·연립다세대 매매/전월세 실거래가 (중랑·송파·강동·서초, 최근 2개월) | `data/trades/<종류>/<법정동코드>_<연월>.json` |
| 온비드 부동산 물건목록 중 관심 지역 | `data/onbid/latest.json` |
| 날짜별 요약 | `data/daily/<날짜>.md`, `data/summary.json` |

설정
1. 공공데이터포털 인증키(일반 인증키, Encoding)를 저장소 **Settings → Secrets and variables → Actions → New repository secret**에 이름 `DATA_GO_KR_KEY`로 등록합니다. 키를 코드나 채팅에 붙이지 마세요.
2. 온비드 요청주소는 공공데이터포털 마이페이지의 활용신청 상세에서 확인해 `config/collect.json`의 `onbid.url`에 넣습니다(키 부분 제외). 비어 있으면 온비드는 건너뜁니다.
3. **Actions → 공공데이터 매일 수집 → Run workflow**로 바로 시험 실행할 수 있습니다.

지역·기간·대상은 `config/collect.json`에서 바꿉니다. 건축물대장은 물건별 조회용이라 매일 수집에는 넣지 않았습니다.
테스트: `python3 -m unittest scripts/test_collect_public_data.py`

## 다음 단계 아이디어
- 공공데이터포털 실거래 API · 한국은행 ECOS 금리를 GitHub Actions로 주기 수집해 `data/`에 커밋
- ver1.0의 지역 경계 지도 레이어를 상대매력도 탭에 연결
- 상대매력도 팩터의 표본 외 검증 결과를 검증 상태 표에 반영

> 투자 권유가 아닌 분석 보조 도구입니다. 세율·대출 규제·권리관계는 반드시 원문과 전문가를 통해 확인하세요.
