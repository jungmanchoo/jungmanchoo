# 떼껄룩 팀 AGENTS.md

떼껄룩은 여러 브랜드가 들어와 옷을 파는 패션 플랫폼이고, 3D로 옷이 몸에 맞는지 확인하는 기능이 있습니다. 협업 규칙은 `CONTRIBUTING.md`에 있습니다.

## 폴더
- `web/`: 화면 (Next.js, TypeScript, Tailwind, shadcn/ui)
- `api/`: 쇼핑몰 서버 (NestJS, TypeScript, PostgreSQL)
- `body-3d/`: 체형 분석과 3D 변환 (Python, FastAPI)
- 실행과 테스트 명령은 각 폴더의 README에 적습니다.

## 지킬 것
- `main`과 `develop`에 직접 push하지 않고, `develop`에서 브랜치를 만들어 작업합니다.
- 커밋, PR, 이슈에 `Co-Authored-By`, "Generated with Claude Code" 같은 Claude 표시를 넣지 않습니다. PR은 사람이 GitHub 웹에서 만듭니다.
- 응답 모양: 목록 `{ items, nextCursor, total }`, 오류 `{ code, message, details }`. 데이터 번호는 UUID, 가격은 숫자, 시간은 UTC.
- 3D는 ADR-001을 따르고, 다르게 만들어야 하면 멈추고 사람에게 묻습니다.
- 내 담당이 아닌 폴더를 고쳐야 하면 고치기 전에 사람에게 알립니다.
- 비밀 값은 코드에 넣지 않고 `.env`에서 읽습니다.
- 한국어로, 결론을 먼저 답합니다.
