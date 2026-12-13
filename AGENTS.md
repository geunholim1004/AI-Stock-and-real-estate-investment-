# AGENTS.md — 이 저장소에서 일하는 모든 AI의 공통 규칙

Claude, ChatGPT(Codex), Gemini 등 어떤 AI든 이 규칙을 따릅니다.

## 시작과 끝
1. 시작: [HQ.md](HQ.md)를 읽고 "다음 할 일"에서 **하나만** 고른다. "진행 중"으로 옮기고 이름·날짜를 적는다.
2. 작업: 새 브랜치(`<ai이름>/<짧은-설명>`)에서 한다. `main`에 직접 푸시하지 않는다.
3. 끝: PR을 열고, HQ.md의 상태·다음 할 일·결정 기록을 갱신한다. 끝내지 못했으면 어디까지 했는지 "진행 중"에 남긴다.

## 역할
- **실행 담당(아무 AI)**: 수집·계산 코드, 데이터 정리, 문서·콘텐츠 초안.
- **검토 담당**: 다른 AI가 만든 PR을 읽고 버그·규칙 위반을 지적한다. 만든 AI가 자기 PR을 승인하지 않는다.
- **오너(Edward)**: 머지, 투자 결정, 돈이 움직이거나 외부에 공개되는 모든 일.

## 꼭 지킬 것
- 인증키·비밀번호를 코드, 커밋, 채팅에 넣지 않는다. 키는 GitHub Secrets(`DATA_GO_KR_KEY` 등)로만 쓴다.
- 데이터가 없으면 만들어내지 않는다. 예시·가정 값은 항상 "가정"이라고 표시한다.
- 투자 권유 표현을 쓰지 않는다. 입찰·매수 판단은 오너가 한다.
- 반복해서 돌아가는 일은 AI 호출보다 **코드로** 만든다(토큰 절약).
- 바꾼 코드는 테스트를 돌린다:
  - `python3 -m unittest scripts/test_collect_public_data.py`
  - `python3 -m unittest scripts/auction_model/test_model.py`
- 금액 단위는 만원을 기본으로 하고, 다를 때는 명시한다.

## 구조
- `scripts/collect_public_data.py` 공공데이터 수집 (설정: `config/collect.json`)
- `scripts/auction_model/` 경매 판정 모형
- `data/` 수집 결과 (Actions가 매일 커밋)
- `index.html`, `assets/` 분석 사이트 (GitHub Pages)
