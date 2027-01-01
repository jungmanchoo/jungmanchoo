# 지금 상태 (HANDOFF)

팀 전체의 상태입니다. 폴더 하나의 자세한 상태는 그 폴더의 `HANDOFF.md`에 있습니다.

- **기준:** 2026-12-27, `develop`의 `826ab73`
- **확인:** `826ab73`의 GitHub Actions에서 모든 검사와 이미지 만들기가 통과했습니다. [V] (실행 번호 52075124170)
- **목표:** 여러 브랜드의 옷을 팔고, 3D로 옷이 몸에 맞는지 보여 주는 패션 플랫폼

## 폴더별 상태
| 폴더 | 지금 | 자세히 |
|---|---|---|
| `web/` 화면 | 손님, 판매자, 운영자 화면이 있음. 팀 서버에서는 쇼핑몰 서버를 부르고, `NEXT_PUBLIC_API_URL`이 비어 있으면 연습 서버로 움직임 | [`web/HANDOFF.md`](../web/HANDOFF.md) |
| `api/` 쇼핑몰 서버 | 가입, 로그인, 체형, 상품, 찜, 장바구니, 주문, 반품, 판매자, 운영자 주소가 있음 | [`api/HANDOFF.md`](../api/HANDOFF.md) |
| `clerk/` 껄룩이 서버 | 팀 서버에서 켜져 있고, 로그인한 손님의 치수를 쇼핑몰 서버에서 받아 사이즈를 잼. 팀 서버의 화면이 이 서버에 물음 | [`clerk/HANDOFF.md`](../clerk/HANDOFF.md) |
| `deploy/` 배포 | `develop`에 합치면 `web`, `api`, `clerk`, `body-3d`가 팀 서버(2026-12-31에 AWS로 옮김)에 자동으로 올라감. 공유 DB에 옷 149벌이 있고 화면은 `/api`로 쇼핑몰 서버를, `/clerk`로 껄룩이 서버를 부름 | [`deploy/HANDOFF.md`](../deploy/HANDOFF.md) |
| `body-3d/` 체형 분석과 3D | 사진 두 장으로 치수를 잼. 팀 서버(AWS)에서 그래픽카드 없이 돌고, `api`가 부름. 체형 리포트 화면에서 사진을 보내 잴 수 있음. 3D는 아직 없음 | [`body-3d/HANDOFF.md`](../body-3d/HANDOFF.md) |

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
- 아직 정하지 않은 것은 `docs/api.md` 14번에 모여 있습니다.
- ADR-001(3D 결정 기록)이 이 레포에 없습니다. 3D 작업을 시작하기 전에 필요합니다. [V] (`git grep ADR-001`)
- 공유 DB의 후기 6,607개와 그 후기를 쓴 손님 1,100명, 주문 6,607건은 2026-12-29에 넣은 시험용입니다. 파는 옷 110벌에 50~80개씩 있고, 이메일이 `review-seed-`로 시작하며 로그인할 수 없습니다. 발표에서는 시험용이라고 말하고, 서버를 바깥에 열기 전에 지웁니다. 지우는 SQL은 @NARi3040이 갖고 있습니다. [V] (`docs/progress/2026-12-29-clerk-shop-reviews.md`)
