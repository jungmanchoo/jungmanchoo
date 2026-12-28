# 화면 (web)

떼껄룩의 손님, 판매자, 운영자 화면입니다. Next.js, TypeScript, Tailwind를 씁니다.

## 실행
Node.js 22 이상과 pnpm이 필요합니다. 아래 명령은 `web/` 폴더에서 실행합니다.

```bash
pnpm install
pnpm dev
```

브라우저에서 http://localhost:3000 을 엽니다.

### 서버와 잇기
아무것도 적지 않으면 브라우저 안의 연습 서버와 연습 규칙이 답합니다. 서버와 이으려면 `web/.env.local`에 주소를 적고 다시 켭니다. 주소 끝에 `/`를 붙이지 않습니다. `pnpm build`로 만든 화면은 빌드할 때의 주소를 씁니다.

| 값 | 잇는 서버 | 예 |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | 쇼핑몰 서버(`api/`) | `http://localhost:4000` |
| `NEXT_PUBLIC_CLERK_URL` | 껄룩이 서버(`clerk/`) | `http://localhost:4100` |

쇼핑몰 서버와 이으면 가입, 로그인, 내 체형, 사진으로 치수 재기, 상품, 찜, 장바구니, 주문, 반품 신청, 수선집, 입점 신청, 옷 한 벌 올리기, 판매자의 주문과 반품, 운영자의 입점과 상품 확인, 껄룩이가 기억하는 취향을 서버에서 받습니다. 서버의 `WEB_ORIGIN`에 화면 주소가 있어야 로그인이 됩니다. 사진으로 치수를 재는 것은 연습 서버에서는 되지 않습니다.

서버에 아직 없는 것은 이렇게 됩니다.
- **숨김:** 인기 브랜드, 브랜드 거르기, 검색어 추천, 내 몸에 맞는 옷만 보기, 쿠폰 목록, 후기 쓰기, 판매자 첫 화면의 정산, 운영자 첫 화면의 정산
- **그림 마네킹이 나옴:** 서버에 3D 목록이 없을 때 상품 화면의 "입은 모습"과 체형 리포트(`/report`)의 "내 아바타". 서버가 `GET /products/:id/model`이나 `GET /me/body/model`로 3D 파일을 주면 각각 그 옷이나 비슷한 체형의 몸만 3D로 바뀝니다. 지금은 연습 서버의 일자 슬랙스(차콜)와 몸에만 도형으로 만든 임시 파일(`public/practice-3d/`)이 있습니다. 체형을 넣어야 보입니다.
- **이 브라우저에만 저장:** 옷장, 최근 본 옷. 로그아웃하면 모두 지웁니다.
- **예시 상품이 나옴:** 오늘 뭐 입지(지금은 숨김), 자료를 읽어 옷 채우기, 판매자와 운영자의 나머지 화면(위쪽에 예시라고 적힘)

로그인한 손님이 보고 입어 본 옷은 서버에도 알립니다. 홈의 "취향 맞춤 추천"과 "최근 본 상품"은 그 기록으로 서버가 골라 줍니다.

둘은 따로 켜고 끕니다. 껄룩이만 이을 때는 껄룩이 서버의 `EXAMPLE_SHOPPER`를 `guest`로 둡니다. 까닭은 [`clerk/README.md`](../clerk/README.md)에 있습니다.

## 확인
PR을 올리기 전에 아래 명령이 차례대로 오류 없이 끝나는지 봅니다.

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm test:pages
```

`pnpm test:pages`는 빌드한 화면을 켜고 `/screens`에 있는 모든 화면을 열어, 오류가 나거나 비어 있는 화면을 알려 줍니다. 컴퓨터에 Chrome이 설치되어 있어야 합니다. `NEXT_PUBLIC_API_URL`과 `NEXT_PUBLIC_CLERK_URL`을 비운 빌드에서 돌립니다.

## 폴더
- `src/app/`: 주소마다 파일이 하나씩 있습니다. 화면의 내용은 `src/features/`에 둡니다.
- `src/app/globals.css`: 색, 글꼴처럼 모든 화면이 함께 쓰는 모양입니다.

## 숨긴 화면
룩로그는 12월 30일 발표에서 보여 주지 않아 숨겨 두었습니다. 코드는 그대로 있고, `src/features/community/looklog.ts`의 `showLooklog`를 `true`로 바꾸면 메뉴, 홈, 상품 화면, 마이페이지, 옷장에 다시 나옵니다. 숨긴 동안 `/community` 주소를 직접 열면 홈으로 갑니다.

오늘 뭐 입지, 알림, 사진으로 찾기, 선물하기, 판매자에게 묻기는 겉모습만 있고 실제로는 되지 않아 숨겨 두었습니다. `src/features/shell/unready.ts`의 `shows`에서 기능마다 따로 켭니다. 숨긴 동안 그 주소를 직접 열면 홈으로 가고, 껄룩이는 상품 정보에 없는 것을 물으면 적혀 있지 않다고만 답합니다.

화면 목록(`/screens`)은 개발할 때 보는 화면이라 사이트에 링크가 없습니다. 주소를 직접 엽니다.

## 3D 피팅 화면
`public/fitting/`은 Next.js를 거치지 않고 그대로 열리는 화면입니다. 손님은 `/products/상품번호/fitting`에서 사이트의 메뉴 아래에 끼워 넣은 모습으로 봅니다(`src/features/fit/fitting-page.tsx`). 색과 글꼴, 단추 모양은 `public/fitting/look.css`에서 사이트에 맞춥니다. 이때만 `guest.js`가 자세한 값과 단추를 접고 배경을 밝게 하며, `mannequin.js`가 아바타를 매장 마네킹처럼 그립니다. 비교 화면의 담기 단추는 추천한 사이즈를 `fitting-page.tsx`에 알리고, 장바구니에 담는 일은 거기서 합니다. 아래 주소를 바로 열면 모든 단추가 보입니다. 계산은 모두 보는 사람의 브라우저에서 합니다.

- `/fitting/fit_compare.html`: 사이즈별 비교, 착용감 비교, 종합 추천과 수선
- `/fitting/webcam_tryon.html`: 내가 직접 움직여 보기, 내가 직접 입어 보기
- `/fitting/phones.html`: 휴대폰 5대로 보는 발표용 화면

3D 옷과 체형, 몸을 읽는 모델은 레포에 올리지 않고 서버의 `/photos/3d/`에 둡니다. 없으면 상품 화면의 "입은 모습"과 옷장에 그림 마네킹이 나오고, 비교 버튼은 나오지 않습니다.

상품 화면의 "입은 모습"은 `webcam_tryon.html?embed&shop`을 끼워 넣어 3D 아바타를 보여 줍니다(`src/features/fit/avatar-view.tsx`). 옷과 체형은 위의 목록에서 고릅니다(`src/features/fit/fitting-list.ts`). 목록에 옷이나 체형을 더하면 코드를 고치지 않아도 나옵니다.

- 목록에는 옷을 만든 색이 없어서 아바타의 옷은 고른 색으로 바뀌지 않습니다. 색이 두 개 이상인 상품에는 색이 다를 수 있다고 적습니다.
- 체형은 성별이 같고 키가 가장 가까운 것을 고릅니다. 손님의 치수로 만든 몸은 아닙니다.
- 목록에 없는 옷은 `bare`를 붙여 몸만 보여 주고, 아직 입혀 볼 수 없다고 적습니다.
- 한 체형에 한 사이즈만 만들어 둔 옷은 버튼에 "비교" 대신 그 사이즈를 적습니다.

"거울로 보기"(`/mirror`)는 이 목록에서 손님의 체형에 입혀 볼 수 있는 옷만 보여 줍니다. 옷을 고르면 `/products/상품번호/fitting?camera=`이 `webcam_tryon.html?wear`를 끼워 넣고 바로 카메라를 켭니다. `camera`의 값은 상의면 `top`, 하의면 `bottom`입니다. 카메라는 HTTPS 주소나 `localhost`에서만 켜집니다.

| 자리 | 넣는 것 |
|---|---|
| `/photos/3d/out/` | 3D 옷, 체형, 치수와 착용감 값 |
| `/photos/3d/vendor/` | Three.js, MediaPipe와 모델 |
| `/photos/3d/products.json` | 상품 번호와 3D 옷을 짝지은 목록 |
| `/photos/3d/fitting.json` | 치마 치수, 겉옷과 정장 목록, 체형마다 처음 입는 옷. 상품에서 온 값이라 레포에 올리지 않습니다 |

```json
{
  "bodies": [{ "id": "p", "sex": "female", "heightCm": 163 }],
  "products": { "00000000-0000-7000-8000-000000000021": { "garment": "bluedenim", "bodies": ["p"] } }
}
```

옷장(`/closet`)도 같은 창으로 상의와 하의를 함께 입은 아바타를 보여 줍니다(`src/features/closet/closet-avatar.tsx`). 상의는 `product`와 `size`, 하의는 `other`와 `os`로 넘기고, 같은 체형에서 옷만 바꿀 때는 창을 새로 열지 않고 `item`을 보냅니다.

- 성별이 같은 체형 가운데 고른 옷을 가장 많이 입을 수 있는 몸을, 같으면 키가 가까운 몸을 고릅니다(`src/features/fit/dress-up.ts`).
- 3D가 없거나, 그 사이즈가 없거나, 함께 입힐 수 없는 옷은 빼고 까닭을 적습니다. 윗옷은 한 벌만 입을 수 있어서 상의와 아우터를 같이 고르면 아우터를 입습니다.
- 밑단을 줄인 길이는 아바타에 나타나지 않습니다.

그 밖에 지킬 것입니다.

- 추천 기준은 상품 화면과 같습니다. `src/features/fit/fit-rules.ts`의 숫자를 바꾸면 `public/fitting/fit-rule.js`도 같이 바꿉니다. 다르면 `pnpm test`가 실패합니다.
- 녹화한 영상은 서버로 보내지 않고 보는 사람의 컴퓨터에만 내려받습니다. 지연 측정은 주소에 `lag`를 붙였을 때만 나오고, 잰 숫자를 쇼핑몰 서버의 `/lag`로 보냅니다. 서버의 주소는 `public/fitting/lag.js`에 있습니다. 지연 측정 창의 "지연 개선"은 방금 읽은 관절 숫자나 정해진 동작을 설정만 바꿔 가며 다시 틀고, 가장 빠른 설정을 그 브라우저에 저장합니다(`public/fitting/tune.js`). 관절 숫자는 서버로 보내지 않습니다.
- 천을 계산하는 `cloth.wasm`의 원본은 `fitting-engine/`에 있고, `fitting-engine/build.sh`로 다시 만듭니다.
