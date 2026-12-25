# 2026-12-26 판매자가 올린 옷을 운영자가 확인해 파는 주소 만들기

이슈: #56
브랜치: `feature/api-seller-products`

## 바꾼 것
- 입점 신청(`/seller/shop`), 옷 올리기와 고치기, 재고 고치기(`/seller/products`), 운영자 확인(`/ops/shops`, `/ops/products`)을 만들었습니다.
- `GET /me`가 맞는 `role`과 `shop`을 줍니다.
- 재고를 모를 때 팔린 옷은 취소해도 재고가 늘지 않게 했습니다(#63의 남은 의견).

## 표가 바뀝니다
`20261226050000_add_shops`가 `users.role`, `brands.owner_id`, `brands.status`, `brands.request_note`, `products.request_note`, `order_items.stock_taken`을 더합니다. 지우는 칸은 없습니다. **합친 뒤 공유 DB에 `pnpm db:deploy`를 실행해야 합니다.** 반영하기 전에 새 서버가 켜지면 로그인과 상품 목록이 500을 답합니다. 지금 켜져 있는 서버는 먼저 반영해도 그대로 됩니다.

운영자는 DB를 관리하는 사람이 정합니다(`api/prisma/README.md`).

## 정한 것
- 가게와 브랜드를 한 표에 둡니다. 가게 이름이 곧 손님이 보는 브랜드 이름이라, 나누면 두 이름을 늘 맞춰야 합니다.
- 입점 신청은 이름만 받습니다. 사업자 번호와 계좌는 암호화를 정한 뒤에 받습니다.
- 크롤링한 옷은 주인이 없어서 운영자 화면에 나오지 않습니다.

## 아직 안 되는 것
- 옷 사진 올리기. 사진을 저장할 곳을 정해야 합니다(`docs/api.md` 13번, 14번).
- 이상한 치수를 되묻기(#57). 그래서 `risk`는 늘 `null`입니다.

## 확인
- `api/`에서 `pnpm typecheck`, `pnpm test`, `pnpm build`가 통과했습니다.
