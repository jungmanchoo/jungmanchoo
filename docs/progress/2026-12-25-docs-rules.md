# 2026-12-25 AI와 함께 일하는 규칙과 문서 추가

브랜치: `feature/docs-rules`

## 바꾼 것
- `AGENTS.md`: 절대 규칙, 목표, 용어, "지킬 것"의 자세한 규칙, AI가 코드를 쓸 때의 규칙, 문서 규칙을 더했습니다. 세션을 시작할 때 `docs/HANDOFF.md`를 읽게 했습니다.
- `CONTRIBUTING.md`: 커밋 메시지, PR 크기, AI로 만든 코드, 리뷰, 충돌을 줄이는 방법을 더했습니다.
- `docs/WORKFLOW.md`(일하는 방법과 문서 지도), `docs/HANDOFF.md`(팀 전체의 상태), `web/HANDOFF.md`와 `api/HANDOFF.md`(폴더의 상태), `docs/progress/`(기록)를 만들었습니다.
- 이슈 템플릿 세 개와 부분 라벨을 만들고, AI가 일하기 전에 이슈를 읽고 하는 동안 고치게 했습니다.

## 까닭
- 코드를 대부분 AI가 쓰는데, AI가 지킬 규칙과 지금 상태를 모아 둔 문서가 없었습니다. 새로 시작하는 사람과 AI가 git 기록과 PR에서 다시 찾아야 했습니다.
- 기록을 파일 하나에 모으면 동시에 열린 PR마다 같은 줄에서 충돌합니다. 그래서 작업마다 파일을 나누고, HANDOFF는 폴더 담당이 하루에 한 번 자기 폴더 것만 고칩니다.

## 규칙의 출처
| 규칙 | 출처 |
|---|---|
| 커밋 메시지, 12시간 리뷰, 스크럼, 정하는 방법, 발표 전날 동결 | [협업 프로세스](https://github.com/jungmanchoo/jungmanchoo/discussions/2) |
| 핏이 먼저, "찜"으로 통일, 이름에 AI를 붙이지 않기 | 회의록 [#21](https://github.com/jungmanchoo/jungmanchoo/discussions/21), [#27](https://github.com/jungmanchoo/jungmanchoo/discussions/27) |
| 사이즈는 하나, 애매할 때만 두 개. 얼굴과 개인 정보 보호 | 회의록 [#29](https://github.com/jungmanchoo/jungmanchoo/discussions/29) |
| 금액과 주문, 단면과 둘레, 껄룩이는 제안만 | `web/src/api/contract.ts`, `web/src/features/fit/`, `web/src/features/clerk/agent-contract.ts` (`e10f6fc`) |
| API와 DB, 모르는 값은 `null` | `docs/api.md`, `api/prisma/README.md` (`fb15244`) |

문서의 구성과 `P1`, `P2`, `nit`, `q` 표시는 [dae-pa](https://github.com/jungwoo9454/dae-pa)의 문서를 참고했습니다.

## 새로 제안하는 것
회의에서 정한 적이 없어서 이 PR에서 팀이 확인해야 합니다.

- 리뷰 의견의 `P1`, `P2`, `nit`, `q` 표시와 리뷰하는 순서
- `AGENTS.md`의 "AI가 코드를 쓸 때"와, 얼굴 사진과 몸 치수를 로그에 남기지 않는 규칙
- 리뷰 봇만 보고 승인하지 않기
- 무엇을 이슈로 만들지, AI가 이슈를 고치는 방법
- 함께 쓰는 파일을 고치기 전에 Slack에 알리기
- D-team-01: 문서를 코드와 함께 고친다
- 큰 기능은 코드보다 설명서를 먼저 쓰고, 버그를 고칠 때 테스트를 넣기
- 협업 프로세스 글의 리뷰 시간, 스크럼 시간, 동결 기간은 추천으로 적혀 있고 투표 칸이 비어 있습니다. 이것도 이 PR에서 함께 확인합니다.

## 뺀 것
- PR 크기의 숫자(400줄, 파일 10개)는 리뷰에서 빼기로 했습니다. 한 가지 일만 담는지로 봅니다.
- 모든 작업을 이슈에서 시작하고 브랜치 이름에 이슈 번호를 넣는 규칙은 넣지 않았습니다. 큰 일, 부탁할 일, 정할 것만 이슈로 만듭니다.

## 확인
- 문서만 바꿔서 typecheck와 test는 돌리지 않았습니다.
