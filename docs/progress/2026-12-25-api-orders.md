# 2026-12-25 주문 주소 추가

브랜치: `feature/api-orders`. `feature/api-cart` 위에서 만들었습니다.

## 바꾼 것
- `POST /orders/quote`, `POST /orders`, `GET /orders`, `GET /orders/:id`, `POST /orders/:id/cancel`, `GET /repair-shops`를 만들었습니다.
- `docs/api.md`에 400을 답하는 때와, 취소하면 재고와 쿠폰이 돌아온다는 것을 적었습니다.

## 까닭
- 재고 줄이기, 주문 만들기, 장바구니 비우기를 한 번에 합니다. 도중에 하나라도 안 되면 모두 처음으로 돌아갑니다.
- 재고는 남은 수가 충분할 때만 줄입니다. 마지막 한 벌을 여러 명이 동시에 주문해도 한 명만 살 수 있습니다.
- 재고를 `product_id`, `id` 순서로 줄입니다. 까닭은 PR #45의 `api/prisma/README.md`에 있습니다.
- 판매자가 배송 상태를 바꾸는 주소를 만들 때도 `shipments` 줄을 고쳐야 취소와 겹치지 않습니다.

## 사람이 정한 것
- 주문은 로그인해야 하고, 짧은 주문번호는 DB가 만듭니다. 소망이 정했습니다.

## 임시로 둔 것
- 결제 방식을 정하지 않아서, 주문하면 바로 결제된 것으로 봅니다(`docs/api.md` 14번).
- 수선비 3,000원과 배송비 0원은 화면의 임시 값입니다(`api/src/orders/quote.ts`).

## 남은 것
- 받는 사람의 이름, 전화번호, 주소를 암호화하지 않고 저장합니다. 방식을 정할 때까지 실제 값으로 주문하지 않습니다.
- 한 브랜드의 옷에만 쓰는 쿠폰, `GET /me/coupons`, 쿠폰 받기, "잘 받았어요"는 만들지 않았습니다.
- 산 기록(`product_actions`의 `buy`)은 PR #45의 표가 합쳐진 뒤에 남깁니다.
- 화면은 아직 이 서버에 연결하지 않았습니다.

## 확인
- `pnpm typecheck`, `pnpm test`, `pnpm build`가 통과했습니다. 주문 테스트는 `api/src/orders/orders.spec.ts`에 있습니다.
