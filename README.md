# TO DO LIST

두 사람이 함께 쓰는 플래너 (일정 · 할일 · 루틴 · 데일리 메모). Vercel(호스팅) + Supabase(로그인·데이터).

## 파일 구조
- `index.html` — 화면 틀
- `css/app-*.css` — 디자인
- `js/load.js` — `js/part-*.js` 를 순서대로 이어 붙여 실행
- `js/part-01.js` … — 앱 코드 조각 (한 덩어리를 20KB 이하로 나눈 것, 단독 실행 불가)
- `config.js` — Supabase 주소와 공개(publishable) 키
- `sw.js`, `manifest.webmanifest`, `icons/` — 홈 화면 설치·오프라인
- `vendor/supabase.js` — Supabase 라이브러리
- `api/chat.js` — AI 채팅 서버 함수 (Vercel). Gemini API를 직접 호출합니다(추가 라이브러리 없음). 키는 Vercel 환경변수에만 있고 브라우저에는 없습니다

데이터는 이 저장소가 아니라 Supabase에 있고, 보안 규칙으로 플래너 멤버만 접근할 수 있습니다.

## AI 채팅
- 화면의 AI 칸에 말로 적으면 Gemini가 일정·할일·루틴·메모를 넣고 바꿉니다. 함께 쓰는 사람도 자기 로그인으로 씁니다.
- 바꾸는 작업은 브라우저에서 각자 로그인으로 실행돼서, 버튼으로 할 때와 같은 권한 규칙이 적용됩니다(상대 일정·할일은 보기만).
- 삭제, 그리고 일정·할일 2개 이상을 한 번에 바꾸는 요청은 채팅에서 '적용'을 눌러야 반영됩니다.
- Vercel 환경변수: `GEMINI_API_KEY`(필수, AI Studio 무료 키), `AI_OWNER_EMAIL`(필수, 플래너를 만든 계정 이메일), `AI_DAILY_LIMIT_PER_USER`(선택, 기본 100), `AI_DAILY_LIMIT_PER_PLANNER`(선택, 기본 300), `GEMINI_MODEL`(선택, 기본 gemini-3.5-flash-lite), `GEMINI_THINKING`(선택, 기본 low).
- 사용 횟수는 Supabase `ai_usage` 표에 사람별·하루별로 쌓입니다(`003_ai.sql`).
