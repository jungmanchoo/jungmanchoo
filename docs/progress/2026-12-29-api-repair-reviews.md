# 2026-12-29 수선집의 별점과 후기 주소 만들기

브랜치: `feature/api-repair-reviews` (이슈 #519)

## 왜
수선집의 별점은 지어낸 값이라 #490에서 화면에서 뺐고, 손님이 평가하는 기능이 생기면 다시 보여 주기로 했습니다. 수선집의 후기를 담을 표도, 쓰는 주소도 없었습니다.

## 바꾼 것
- 표 `repair_reviews`를 더했습니다. 주문 하나에 후기 하나이고, 쓴 사람과 수선집은 주문에서 읽습니다. 같은 값을 두 번 적지 않아 서로 달라질 일이 없습니다.
- `GET /repair-shops`가 지어낸 `stars` 대신 후기에서 센 `starAverage`와 `reviewCount`를 줍니다. 후기가 없으면 `starAverage`는 `null`입니다.
- `GET /repair-shops/:id/reviews`로 후기를 보고, `POST /repair-reviews`로 씁니다(`api/src/orders/repair-shops.controller.ts`).
- 주문에 `repairShop`을 더했습니다. `canReview`가 `true`일 때만 후기를 쓸 수 있습니다. 수선한 옷이 든 배송을 모두 받아야 하고, 판매자가 취소한 배송은 기다리지 않습니다.

## 정한 것
- 사용자가 정함: 밑단 수선을 맡긴 주문을 받은 손님만, 주문 하나에 한 번 쓴다. 후기는 DB에 저장한다.
- AI가 우선 고름: 후기를 고치거나 지우는 주소는 만들지 않았습니다.
- `repair_shops.stars` 칸은 읽지 않지만 남겨 두었습니다. 칸을 지우는 SQL이 있으면 자동 배포가 멈추기 때문입니다.

## 확인
- `api/`에서 `pnpm typecheck`, `pnpm build`, `pnpm test`가 통과했습니다. 새 테스트는 `src/orders/repair-shops.spec.ts`입니다.
- `src/orders/orders.spec.ts`의 `/repair-shops` 테스트는 답의 모양이 바뀌어 기대값을 고쳤습니다.
- 로컬 DB에 수선집 세 곳과 시험용 후기 174개를 넣고 `feature/web-repair-reviews`의 화면과 이어, 주문부터 후기 쓰기까지 눌러 봤습니다.

## 확인하지 못한 것
- 팀 서버와 공유 DB

## 남은 것
- 공유 DB에는 수선집이 없습니다(2026-12-29 확인). 이 PR을 배포한 뒤 수선집 세 곳과 시험용 후기를 넣습니다. 시험용 후기는 공개하기 전에 지웁니다.
