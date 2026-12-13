# 아침 카톡 보고 설정 (Edward가 한 번만 하면 됨, 약 15분)

키와 토큰은 **채팅에 붙여 넣지 말고** GitHub Secrets에만 넣습니다.
저장소: https://github.com/geunholim1004/AI-Stock-and-real-estate-investment- → Settings → Secrets and variables → Actions → New repository secret

## 1. 카카오 앱 만들기
1. https://developers.kakao.com 로그인 → 내 애플리케이션 → 애플리케이션 추가 (이름 예: 경공매보고)
2. 앱 키 → **REST API 키** 복사 → Secret `KAKAO_REST_API_KEY` 로 저장
3. 카카오 로그인 → 활성화 ON
4. 카카오 로그인 → Redirect URI 등록: `https://geunholim1004.github.io/AI-Stock-and-real-estate-investment-/`
5. 동의항목 → **카카오톡 메시지 전송(talk_message)** → 선택 동의로 설정
6. 플랫폼 → Web → 사이트 도메인에 `https://github.com` 추가 (카톡의 "전체 보기" 버튼 링크용)
7. (보안 → Client Secret 을 켰다면) 그 값을 Secret `KAKAO_CLIENT_SECRET` 로 저장. 안 켰으면 건너뜀

## 2. refresh token 받기
1. 브라우저 주소창에 아래를 넣습니다 (`REST키` 부분만 바꿈):
   `https://kauth.kakao.com/oauth/authorize?client_id=REST키&redirect_uri=https://geunholim1004.github.io/AI-Stock-and-real-estate-investment-/&response_type=code&scope=talk_message`
2. 동의하면 주소창이 `...?code=긴문자열` 로 바뀝니다. `code=` 뒤의 값을 복사합니다 (10분 안에 다음 단계).
3. Windows PowerShell 에서 (REST키, 코드 바꿈. Client Secret 을 켰다면 `client_secret=값;` 추가):
   ```powershell
   $r = Invoke-RestMethod -Method Post https://kauth.kakao.com/oauth/token -Body @{grant_type='authorization_code';client_id='REST키';redirect_uri='https://geunholim1004.github.io/AI-Stock-and-real-estate-investment-/';code='코드'}
   $r.refresh_token | Set-Clipboard
   ```
4. 클립보드에 들어간 값을 Secret `KAKAO_REFRESH_TOKEN` 로 저장합니다.

## 3. 시험 발송
Actions → "경공매 아침 카톡 보고" → Run workflow. 카톡 "나와의 채팅"에 메시지가 오면 끝.

## 4. 유지보수
- refresh token 은 약 2달 유효합니다. 만료 1달 전부터 카톡 끝에 "⚠토큰 1달 내 만료,재발급 필요"가 붙으면 2단계만 다시 하면 됩니다.
- 발송이 실패하면 Actions 가 빨간색(실패)으로 표시되고 GitHub 알림 메일이 옵니다.

## 5. 온비드 물건을 실제로 받으려면 (지금은 0건)
공공데이터포털 → 마이페이지 → 활용신청 현황 → "온비드 물건목록" 상세 → **요청주소**(End Point + 상세기능 주소)를 복사해
`config/collect.json` 의 `onbid.url` 에 넣습니다 (인증키 부분 제외). 이것만 하면 수집기가 매일 08:30 에 받아오고 보고에 반영됩니다.

## 빠지는 범위
- **법원경매**: 공식 API 가 없습니다. 예전 보고는 Claude 가 PlayMCP koreaRealty 로 조회했습니다. 자동 보고에서는 빠지고, 주 1회 Claude(또는 제니)가 확인합니다.
- 온비드 공매는 캠코 압류·국유재산 위주라 관심 지역의 3억 이하 아파트·빌라는 드뭅니다. 0건인 날이 많을 수 있습니다.
