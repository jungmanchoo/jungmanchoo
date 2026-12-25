# 지금 상태 (HANDOFF)

팀 전체의 상태입니다. 폴더 하나의 자세한 상태는 그 폴더의 `HANDOFF.md`에 있습니다.

- **기준:** 2026-12-25, `develop`의 `5cdf20f`
- **확인:** `5cdf20f`의 GitHub Actions에서 `web`, `api`, `clerk`의 typecheck와 build, `api`와 `clerk`의 test가 통과했습니다. [V] (실행 번호 51739534371)
- **목표:** 여러 브랜드의 옷을 팔고, 3D로 옷이 몸에 맞는지 보여 주는 패션 플랫폼

## 폴더별 상태
| 폴더 | 지금 | 자세히 |
|---|---|---|
| `web/` 화면 | 손님, 판매자, 운영자 화면이 있고, 연습 서버로 움직임 | [`web/HANDOFF.md`](../web/HANDOFF.md) |
| `api/` 쇼핑몰 서버 | DB에 연결됐고 가입, 로그인, 내 정보가 됨. 상품과 주문 주소는 아직 없음 | [`api/HANDOFF.md`](../api/HANDOFF.md) |
| `clerk/` 껄룩이 서버 | 켜서 말을 걸면 답함. 화면, 쇼핑몰 서버와는 아직 잇지 않음 | [`clerk/HANDOFF.md`](../clerk/HANDOFF.md) |
| `deploy/` 배포 | `web`과 `api`를 팀 서버에 올리는 스크립트가 있음. 서버에서 자동 배포는 아직 켜지 않음 | [`deploy/HANDOFF.md`](../deploy/HANDOFF.md) |
| `body-3d/` 체형 분석과 3D | 아직 없음 | |

새 폴더를 `develop`에 올릴 때 그 폴더의 `HANDOFF.md`도 함께 만듭니다.

## 정한 것
| 번호 | 내용 | 날짜 |
|---|---|---|
| D-team-01 | 문서를 코드와 함께 고친다. 규칙은 `AGENTS.md`의 "문서"를 따른다. | 2026-12-25 |

이 문서가 생기기 전에 정한 것은 `AGENTS.md`의 "지킬 것", `CONTRIBUTING.md`, [회의록](https://github.com/jungmanchoo/jungmanchoo/discussions/categories/회의록)에 있습니다.

## 다음 할 일
1. 열린 PR을 검토하고 합칩니다. 목록은 `gh pr list`로 봅니다.
2. 나머지는 [이슈](https://github.com/jungmanchoo/jungmanchoo/issues)에 있습니다. `gh issue list`로 봅니다. 껄룩이와 배포는 #41~#43, 쇼핑몰 서버와 화면은 #50~#57입니다.

## 여러 폴더에 걸친 문제
- 껄룩이만 따로 연결할 수 없습니다. `NEXT_PUBLIC_API_URL`을 넣으면 상품과 주문도 같은 주소로 요청하는데, `api`에는 아직 그 기능이 없습니다. [V] (`web/src/api/client.ts:6`, `web/src/features/clerk/agent-client.ts:5`)
- 아직 정하지 않은 것은 `docs/api.md` 14번에 모여 있습니다.
- ADR-001(3D 결정 기록)이 이 레포에 없습니다. 3D 작업을 시작하기 전에 필요합니다. [V] (`git grep ADR-001`)
