# 지금 상태 (HANDOFF)

지금 상태만 적습니다. 바뀌면 덧붙이지 않고 그 자리에서 고칩니다. 지난 일은 [`progress/`](progress/)에 있습니다.

- **기준:** 2026-12-25, `develop`의 `e10f6fc`
- **확인:** `e10f6fc`의 GitHub Actions에서 `web`과 `api`의 typecheck와 build, `api`의 test가 통과했습니다. [V] (실행 번호 51714903114)
- **목표:** 여러 브랜드의 옷을 팔고, 3D로 옷이 몸에 맞는지 보여 주는 패션 플랫폼

## 폴더별 상태

### web (화면)
- 손님 화면은 `develop`에 있습니다. 홈, 옷 찾기, 상품, 장바구니, 주문, 가입, 옷장, 껄룩이, 마이페이지, 선물, 중고입니다. [V] (`web/src/features/`)
- `NEXT_PUBLIC_API_URL`이 비어 있으면 브라우저 안의 연습 서버가 답합니다. [V] (`web/src/api/client.ts:5`)
- 껄룩이도 같은 주소를 씁니다. 비어 있으면 AI가 아니라 낱말 규칙이 답합니다. [V] (`web/src/features/clerk/agent-client.ts:4`)
- 판매자 화면은 PR #35, 운영자 화면은 PR #36에 있습니다.

### api (쇼핑몰 서버)
- 상태 확인 주소(`/health`)와 공통 오류 모양만 있습니다. DB에는 연결하지 않습니다. [V] (`api/src/`)
- API 명세 초안은 PR #37, DB 표 초안은 PR #38에 있습니다.

### clerk (껄룩이 서버)
- `feature/llm-start` 브랜치에 있고 아직 push하지 않았습니다. 켜고 확인하는 방법은 그 브랜치의 `clerk/README.md`에 있습니다.

### deploy (배포)
- `feature/deploy` 브랜치에 있고 PR은 아직 없습니다.

### body-3d (체형 분석과 3D)
- 아직 없습니다.

## 정한 것
| 번호 | 내용 | 날짜 |
|---|---|---|
| D-team-01 | 문서를 코드와 함께 고친다. 규칙은 `AGENTS.md`의 "문서"를 따른다. | 2026-12-25 |

이 문서가 생기기 전에 정한 것은 `AGENTS.md`의 "지킬 것", `CONTRIBUTING.md`, [회의록](https://github.com/jungmanchoo/jungmanchoo/discussions/categories/회의록)에 있습니다.

## 다음 할 일
1. 열린 PR을 검토하고 합칩니다. 목록은 `gh pr list`로 봅니다. PR #37이 합쳐지면 `docs/WORKFLOW.md`의 문서 지도에 `api.md`를 더합니다.
2. `feature/llm-start`에 `develop`을 합치고, 껄룩이 서버가 화면이 보내는 `colorName`을 받게 고친 뒤 PR을 만듭니다.
3. `feature/deploy`의 PR을 만듭니다.
4. 화면이 `/clerk`로 보낸 요청을 껄룩이 서버로 넘기는 설정을 정합니다.

## 남은 문제
- 껄룩이만 따로 연결할 수 없습니다. `NEXT_PUBLIC_API_URL`을 넣으면 상품과 주문도 같은 주소로 요청하는데, `api`에는 아직 그 기능이 없습니다. [V] (`web/src/api/client.ts:6`, `web/src/features/clerk/agent-client.ts:5`)
- ADR-001(3D 결정 기록)이 이 레포에 없습니다. 3D 작업을 시작하기 전에 필요합니다. [V] (`git grep ADR-001`)
- `web`에는 자동 테스트가 없습니다. [V] (`web/package.json`)
- `web/README.md`에 연습 서버와 `NEXT_PUBLIC_API_URL` 설명이 없습니다. [V]

## 사람이 확인하지 않은 것
- 이 문서를 쓰면서 화면을 직접 켜 보지 않았습니다. 손으로 눌러 확인한 기록이 있는지는 모릅니다. [?]
