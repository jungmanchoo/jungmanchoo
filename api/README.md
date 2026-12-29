# 쇼핑몰 서버 (api)

떼껄룩의 쇼핑몰 서버입니다. NestJS, TypeScript를 씁니다. 지금은 가입, 로그인, 로그아웃, 내 정보(`/me`), 사진으로 체형 재기(`/me/body/photos`), 상품 목록과 상세(`/products`), 껄룩이 서버가 쓰는 바뀐 상품(`/products/changes`), 인기 검색어(`/searches`), 3D 피팅룸의 지연 기록(`/lag`), 옷을 입힌 3D 파일의 주소(`/products/:id/model`), 비슷한 체형의 3D 몸 파일의 주소(`/me/body/model`), 찜(`/me/wishes`), 껄룩이가 기억하는 취향(`/me/memories`), 장바구니(`/cart`), 주문(`/orders`, `/repair-shops`), 수선집 후기(`/repair-shops/:id/reviews`, `/repair-reviews`), 잘 받았다고 알리기(`/shipments/:id/received`), 후기(`/reviews`, `/me/reviews`, `/products/:id/reviews`), 반품 신청(`/returns`), 입점 신청과 옷 올리기(`/seller/shop`, `/seller/products`), 판매자의 주문과 반품(`/seller/shipments`, `/seller/returns`), 운영자 확인(`/ops/shops`, `/ops/products`, `/ops/returns`)이 됩니다. 장바구니는 로그인하지 않아도 쓰고, 로그인하면 회원의 장바구니에 합칩니다. 주문하면 결제 없이 바로 결제된 것으로 봅니다. 받는 사람의 정보를 암호화하기 전이므로 실제 이름, 전화번호, 주소로 주문하지 않습니다. 주소와 값은 [docs/api.md](../docs/api.md)에 있습니다.

## 실행
Node.js 22(22.22.3 이상), 24(24.15.0 이상), 26 이상 중 하나와 pnpm이 필요합니다. 아래 명령은 `api/` 폴더에서 실행합니다.

```bash
pnpm install
cp .env.example .env
docker compose up -d --wait
pnpm db:setup
pnpm dev
```

http://localhost:4000/health 를 열어 `{"status":"ok"}`가 보이면 됩니다.

DB를 켜고 표를 만드는 방법과 지킬 것은 [prisma/README.md](prisma/README.md)에 있습니다.

연습 회원으로 로그인해 봅니다(Mac 터미널이나 Git Bash). 두 번째 명령이 이름이 `민준`인 내 정보를 답하면 됩니다.

```bash
curl -c cookie.txt -H "Content-Type: application/json" -d '{"email":"minjun@example.com","password":"local-only"}' http://localhost:4000/auth/login
curl -b cookie.txt http://localhost:4000/me
```

운영자 주소는 연습 운영자 `operator@example.com`으로 로그인해서 부릅니다. 비밀번호는 `local-only`입니다. 다른 회원을 운영자로 바꾸는 방법은 [prisma/README.md](prisma/README.md#운영자-정하기)에 있습니다.

상품은 로그인하지 않아도 봅니다. 연습 값에는 옷이 두 벌 있습니다.

```bash
curl "http://localhost:4000/products?kind=pants&sort=cheap"
```

로그인한 손님이 본 옷과 입어 본 옷은 `POST /products/:id/views`와 `/tries`로 남기고, `GET /products/recent`가 그 기록과 닮은 옷을 골라 줍니다. 고르는 식은 `src/products/recommend.ts`에 있습니다.

손님이 찾은 말은 `POST /searches`로 세고, `GET /searches/popular`가 최근 7일의 인기 검색어를 줍니다. 두 번 이상 찾은 말만 나옵니다. 첫 명령을 두 번 실행한 뒤 둘째 명령을 실행하면 `슬랙스`가 보입니다.

```bash
curl -H "Content-Type: application/json" -d '{"q":"슬랙스"}' http://localhost:4000/searches
curl http://localhost:4000/searches/popular
```

`fit`, `similarTo`, `boughtWith` 조건과 `sort=fitting`은 아직 만들지 않아서 400을 답합니다. 상세의 `viewerCount`와 `similarBodies`는 아직 세지 않아서 늘 `null`입니다.

사진으로 체형을 재려면 체형 분석 서버가 필요합니다. 주소는 `BODY_SERVER_URL`로 정하고(기본값 `http://localhost:8000`), 서버를 켜는 방법은 [body-3d/README.md](../body-3d/README.md)에 있습니다.

### 3D 옷 보여 주기
`GET /products/:id/model`은 손님과 비슷한 체형에 입힌 3D 파일의 주소를 답합니다. 3D 파일은 이 서버가 내려 주지 않고, 옷 사진처럼 따로 둔 곳의 주소만 알려 줍니다. 어느 파일이 어느 옷인지는 `MODELS_FILE`이 가리키는 JSON 파일에 적습니다. 부를 때마다 읽으므로 옷을 더한 뒤 서버를 다시 켜지 않아도 됩니다. 비워 두면 모든 옷에 404 `MODEL_NOT_FOUND`를 답합니다.

```json
{
  "presets": [
    { "id": "example-male", "sex": "male", "forHeightCm": [170, 180],
      "body": { "heightCm": 175, "shoulderCm": 45, "chestGirthCm": 96, "waistGirthCm": 80, "hipGirthCm": 95, "inseamCm": 79 },
      "bodyUrl": "/photos/3d/example-male-body.glb" }
  ],
  "models": [
    { "productId": "00000000-0000-7000-8000-000000000021", "size": "M", "colorName": "차콜", "presetId": "example-male",
      "bodyUrl": null, "garmentUrl": "/photos/3d/example-M.glb" }
  ]
}
```

- 위의 치수와 키 범위는 예시입니다. 진짜 값은 3D 파일을 만든 사람에게 받습니다.
- `forHeightCm`은 이 체형을 "비슷한 체형"으로 보여 줄 손님의 키입니다. 성별이 같고 키가 이 안에 드는 체형 가운데 치수가 가장 가까운 것을 고릅니다. 키와 상관없이 모두에게 보여 주려면 `[130, 210]`으로 적습니다.
- 체형의 `bodyUrl`은 그 체형의 몸과 기본옷이 든 GLB입니다. 없거나 `null`이면 `GET /me/body/model`이 404 `MODEL_NOT_FOUND`를 답합니다.
- `size`와 `colorName`은 상품에 적힌 이름과 글자까지 같아야 합니다.
- 옷 파일에 몸이 함께 들어 있으면 `bodyUrl`을 `null`로 적습니다.
- 목록을 잘못 적으면 500을 답하고 까닭을 로그에 남깁니다. 화면에는 그림 마네킹이 나옵니다.
- 3D 파일과 진짜 목록은 레포에 올리지 않습니다.

## 확인
PR을 올리기 전에 세 명령이 오류 없이 끝나는지 봅니다. `pnpm test`는 Docker로 테스트용 DB를 따로 켰다가 지우므로 Docker가 켜져 있어야 합니다. 연습 DB의 값은 바뀌지 않습니다.

```bash
pnpm typecheck
pnpm test
pnpm build
```

## 로그인한 손님만 부르는 주소
컨트롤러나 주소에 `@UseGuards(LoginGuard)`를 붙이고 `@UserId()`로 회원 번호를 받습니다. 예시는 `src/me/me.controller.ts`에 있습니다. 승인된 판매자만 부르면 `@UseGuards(LoginGuard, SellerGuard)`와 `@ShopId()`를, 운영자만 부르면 `@UseGuards(LoginGuard, OperatorGuard)`를 씁니다.

받는 값은 `@Body({ schema })`에 zod로 적습니다. 틀린 칸은 `details`에 저절로 담깁니다.

## 오류를 답하는 방법
모든 오류는 `src/error.filter.ts`가 `{ code, message, details }`로 바꿉니다. 화면이 구분해야 하는 오류는 `code`와 `message`를 함께 정합니다. 하나라도 빠지면 정한 `code`가 쓰이지 않습니다.

```ts
throw new HttpException({ code: "ORDER_NOT_FOUND", message: "없는 주문이에요." }, 404);
```

`code`를 정하지 않은 500번대 오류는 내용을 로그에만 남기고, 화면에는 "잠시 뒤에 다시 해 주세요."라고 답합니다.
