# 2026-12-27 판매자가 저장한 옷을 색 이름의 목록에 넣기

브랜치: `fix/api-color-by-name` (이슈 #314)

## 버그
- **증상:** 색 이름이 "그레이"이고 색 값이 `#7e8260`인 옷은 홈의 "색으로 고르기"에서 그레이 칸에 보이는데, 누르면 나오는 그레이 목록에는 없었습니다.
- **원인:** 홈은 색 이름을 먼저 보고, 쇼핑몰 서버는 옷을 저장할 때 색 값만 봤습니다.

## 바꾼 것
- 서버도 색 이름을 먼저 보고, 모르는 이름일 때만 색 값으로 묶음을 정합니다. (`api/src/seller/listing.ts`, `api/src/products/color-family.ts`)
- 색으로 찾은 목록의 카드와 연습 서버도 색 값만 보고 있어서 같은 함수를 쓰게 했습니다. 카드를 그대로 두면 색이 여러 개인 옷이 찾은 색이 아닌 첫 색으로 보입니다. (`web/src/features/catalog/product-card.tsx`, `web/src/api/mock-server.ts`)

## 고른 까닭
- 화면과 서버의 `color-family.ts`를 첫 줄만 빼고 같은 글로 두고 테스트가 견줍니다. 한쪽에만 색 이름을 더하면 테스트가 실패합니다. `odd-values.ts`와 같은 방법입니다.

## 확인
- 고치기 전에 새 테스트 셋이 실패하고, 고친 뒤 통과했습니다. (`api/src/seller/seller.spec.ts`, `api/src/products/color-family.spec.ts`)
- `api/`에서 `pnpm typecheck`, `pnpm test`, `pnpm build`가, `web/`에서 `pnpm typecheck`, `pnpm build`가 통과했습니다. `clerk/`에서는 화면의 `color-family.ts`를 읽는 `samples.spec.ts`만 돌려 통과했습니다.
- 공유 DB의 `product_colors`를 읽기만 해서 봤습니다. 이미 있는 옷은 이름에 맞는 묶음으로 들어 있어서 고칠 값이 없습니다.

## 남은 문제
- 표에 없는 이름은 여전히 색 값으로 정합니다. 판매자 화면의 색 단추 가운데 "회색"(`#a5a5a3`)은 베이지, "초록"(`#6d8461`)은 카키가 됩니다. 공유 DB에서 확인을 기다리는 옷의 "차콜"은 그레이로 들어 있지만, 판매자가 다시 저장하면 블랙이 됩니다.

## 확인하지 못한 것
- 팀 사이트에서 판매자로 옷을 저장해 보는 것.
