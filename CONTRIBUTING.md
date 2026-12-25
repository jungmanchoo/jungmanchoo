# 정만추 협업 규칙

떼껄룩 서비스 코드를 이 레포에 올릴 때 지킬 것만 적었습니다. 나머지는 문제가 생기면 그때 정합니다.

&nbsp;

## 올리는 방법
- `develop`에서 브랜치를 만들어 작업하고, PR로 합칩니다. 브랜치 이름은 `feature/설명`, `fix/설명`처럼 씁니다.
- 작성자가 아닌 팀원 1명이 승인하면 Squash merge로 합칩니다. `main`과 `develop`에는 직접 push할 수 없습니다(GitHub 보호 규칙).
- PR을 올리기 전에 `docs/HANDOFF.md`의 자기 폴더 부분을 고치고 `docs/progress/`에 기록을 하나 더합니다. 자세한 규칙은 `AGENTS.md`의 "문서"에 있습니다.
- `main`은 항상 배포할 수 있는 상태로 둡니다. `main`에 합치는 것은 소망이 합니다.
- 커밋과 PR에 Claude 표시가 붙지 않게 `~/.claude/settings.json`에 `{ "attribution": { "commit": "", "pr": "" } }`를 넣습니다.

&nbsp;

## 코드 약속
| 부분 | 기술 | 폴더 |
|---|---|---|
| 화면 | Next.js, TypeScript | `web/` |
| 쇼핑몰 서버 | NestJS, TypeScript, PostgreSQL | `api/` |
| 체형 분석과 3D 변환 | Python, FastAPI | `body-3d/` |

- 화면과 서버는 REST로 주고받습니다. 응답 모양은 세 서버가 같습니다. 목록은 `{ items, nextCursor, total }`, 오류는 `{ code, message, details }`입니다.
- 데이터 번호는 UUID, 가격은 숫자(`39000`), 시간은 UTC로 저장합니다.
- 3D 방향은 ADR-001(결정 기록)을 따릅니다.
- 토큰, 비밀번호, API 키는 `.env`에 두고 레포에 올리지 않습니다.
