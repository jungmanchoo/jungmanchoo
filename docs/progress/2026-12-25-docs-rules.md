# 2026-12-25 문서 규칙 추가

브랜치: `feature/docs-rules`

## 바꾼 것
- `AGENTS.md`에 "문서" 규칙을 더하고, 세션을 시작할 때 `docs/HANDOFF.md`를 읽게 했습니다.
- `docs/README.md`(목록), `docs/HANDOFF.md`(지금 상태), `docs/progress/`(기록)를 만들었습니다.
- `README.md`와 `CONTRIBUTING.md`에서 새 문서로 가는 길을 적었습니다.

## 까닭
- 레포가 빠르게 커졌는데 지금 상태를 모아 둔 문서가 없었습니다. 새로 시작하는 사람과 AI가 git 기록과 PR에서 다시 찾아야 했습니다.
- 기록을 파일 하나에 모으면 동시에 열린 PR마다 같은 줄에서 충돌합니다. 그래서 작업마다 파일을 나눴습니다. HANDOFF도 폴더별로 나눠 적습니다.

## 사람이 정한 것
- D-team-01: 문서를 코드와 함께 고친다.

## 확인
- 문서만 바꿔서 typecheck와 test는 돌리지 않았습니다.
