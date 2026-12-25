# 쇼핑몰 서버(api)의 지금 상태

- **기준:** 2026-12-25, `develop`의 `5cdf20f`
- **확인:** GitHub Actions에서 typecheck, test, build가 통과했습니다. [V] (실행 번호 51739534371)

## 상태
- DB에 연결되어 있고 가입, 로그인, 로그아웃, 내 정보(`/me`)가 됩니다. [V] (`src/auth/auth.controller.ts`, `src/me/me.controller.ts`)
- `/me`의 `role`, `shop`, `bodyProfile`은 저장하는 주소가 없어서 기본값만 줍니다. [V] (`README.md`)
- 손님의 행동 기록(`product_actions`)과 기억하는 취향(`memories`)은 DB 표만 있고 주소는 없습니다. [V] (`prisma/schema.prisma`)
- 화면은 아직 이 서버에 연결하지 않았습니다. 이슈 #55에서 합니다.

## 다음 할 일
1. 상품 목록과 상세(#50), 찜(#51), 장바구니(#52, #54), 주문(#53) 주소를 만듭니다.
2. `/me/memories`, `GET /products/changes`, `POST /recommendations/rank`를 만듭니다. 껄룩이 서버가 씁니다. 추천 주소는 `types`에 쓸 낱말을 먼저 정해야 합니다(`docs/api.md` 14번).

## 가입을 열기 전에 할 일
- 로그인을 여러 번 틀렸을 때 막습니다.
- 이름, 이메일과 받는 사람의 이름, 전화번호, 주소를 암호화하는 방식을 정합니다. 정할 때까지 실제 값을 받지 않습니다. [V] (`prisma/README.md`)
- 배포 설정의 메모리 한도를 올립니다(#41). PR #47 리뷰에서 한도가 200MB일 때 로그인이 겹치면 서버가 꺼졌습니다. 그 뒤 비밀번호를 한 번에 하나씩 계산하게 고쳤고, 고친 코드를 200MB로 다시 재지는 않았습니다. [?]

## 남은 문제
- 정하지 않은 것은 `docs/api.md` 14번에 있습니다.
