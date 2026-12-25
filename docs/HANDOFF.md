# 지금 상태 (HANDOFF)

팀 전체의 상태입니다. 폴더 하나의 자세한 상태는 그 폴더의 `HANDOFF.md`에 있습니다.

- **기준:** 2026-12-25, `develop`의 `5cdf20f`
- **확인:** `5cdf20f`의 GitHub Actions에서 `web`, `api`, `clerk`의 typecheck와 build, `api`와 `clerk`의 test가 통과했습니다. [V] (실행 번호 51739534371)
- **목표:** 여러 브랜드의 옷을 팔고, 3D로 옷이 몸에 맞는지 보여 주는 패션 플랫폼

## 폴더별 상태
| 폴더 | 지금 | 자세히 |
|---|---|---|
| `web/` 화면 | 손님, 판매자, 운영자 화면이 있음. 배포한 화면은 쇼핑몰 서버를 부르고, 내 컴퓨터에서는 주소를 적지 않으면 연습 서버로 움직임 | [`web/HANDOFF.md`](../web/HANDOFF.md) |
| `api/` 쇼핑몰 서버 | DB에 연결됐고 가입, 로그인, 내 정보가 됨. 상품과 주문 주소는 아직 없음 | [`api/HANDOFF.md`](../api/HANDOFF.md) |
| `clerk/` 껄룩이 서버 | 켜서 말을 걸면 답함. 화면, 쇼핑몰 서버와는 아직 잇지 않음 | [`clerk/HANDOFF.md`](../clerk/HANDOFF.md) |
| `deploy/` 배포 | `develop`에 합치면 `web`과 `api`가 팀 서버에 자동으로 올라감. 공유 DB에 옷 149벌이 있고 화면은 `/api`로 쇼핑몰 서버를 부름 | [`deploy/HANDOFF.md`](../deploy/HANDOFF.md) |
| `body-3d/` 체형 분석과 3D | 사진 두 장으로 치수를 잼. 쇼핑몰 서버, 화면과는 아직 잇지 않음. 3D는 아직 없음 | [`body-3d/HANDOFF.md`](../body-3d/HANDOFF.md) |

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
- 손님의 치수가 껄룩이 서버에 가지 않습니다. `api`에 체형을 저장하는 주소(`PUT /me/body`)가 없어서, 화면과 이은 껄룩이는 사이즈를 재지 않고 로그인을 안내합니다. [V] (`api/src/me/me.controller.ts`, `clerk/README.md`)
- 아직 정하지 않은 것은 `docs/api.md` 14번에 모여 있습니다.
- ADR-001(3D 결정 기록)이 이 레포에 없습니다. 3D 작업을 시작하기 전에 필요합니다. [V] (`git grep ADR-001`)
