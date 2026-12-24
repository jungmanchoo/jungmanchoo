# 떼껄룩 팀 AGENTS.md

떼껄룩은 여러 브랜드가 들어와 옷을 파는 패션 플랫폼이고, 3D로 옷이 몸에 맞는지 확인하는 기능이 있습니다. 협업 규칙은 `CONTRIBUTING.md`에 있습니다.

## 폴더
- `web/`: 화면 (Next.js, TypeScript, Tailwind. shadcn/ui는 아직 설치하지 않음)
- `api/`: 쇼핑몰 서버 (NestJS, TypeScript, PostgreSQL)
- `clerk/`: 껄룩이(AI 점원) 서버 (NestJS, TypeScript, PostgreSQL과 pgvector). 화면과 주고받는 약속은 `clerk/src/contract.ts`
- `body-3d/`: 체형 분석과 3D 변환 (Python, FastAPI). 아직 없음
- 실행과 테스트 명령은 각 폴더의 README에 적습니다.

## 지킬 것
- `main`과 `develop`에 직접 push하지 않습니다. `develop`에서 `feature/설명`이나 `fix/설명` 브랜치를 만들어 작업하고, PR은 사람이 GitHub 웹에서 만듭니다.
- 커밋, PR, 이슈에 `Co-Authored-By: Claude`, "Generated with Claude Code" 같은 AI 도구 표시를 넣지 않습니다.
- 맡은 일의 폴더 밖을 고쳐야 하면 고치기 전에 사람에게 알립니다.
- 끝났다고 말하기 전에 고친 폴더의 README에 적힌 확인 명령을 실행합니다. 실패한 것과 확인하지 못한 것도 그대로 알립니다.
- 서버의 응답 모양은 모두 같습니다. 목록은 `{ items, nextCursor, total }`, 오류는 `{ code, message, details }`입니다.
- 데이터 번호는 UUID, 가격은 원 단위 정수(`39000`), 시간은 UTC로 저장합니다. 쉼표와 "원", 한국 시간은 화면에서 바꿔 보여 줍니다.
- 사진이나 AI로 추정한 치수와 직접 잰 치수는 구분해서 저장합니다.
- 3D는 ADR-001(결정 기록)을 따릅니다. 아직 이 레포에 없으니 3D 작업을 시작하기 전에 사람에게 문서를 요청하고, 다르게 만들어야 하면 멈추고 묻습니다.
- 비밀 값은 코드에 넣지 않고 `.env`에서 읽습니다.
- 한국어로, 결론을 먼저 답합니다.
