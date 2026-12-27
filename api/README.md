# 쇼핑몰 서버 (api)

떼껄룩의 쇼핑몰 서버입니다. NestJS, TypeScript를 씁니다. 지금은 가입, 로그인, 로그아웃, 내 정보(`/me`), 사진으로 체형 재기(`/me/body/photos`), 상품 목록과 상세(`/products`), 찜(`/me/wishes`), 장바구니(`/cart`), 주문(`/orders`, `/repair-shops`), 반품 신청(`/returns`), 입점 신청과 옷 올리기(`/seller/shop`, `/seller/products`), 판매자의 주문과 반품(`/seller/shipments`, `/seller/returns`), 운영자 확인(`/ops/shops`, `/ops/products`, `/ops/returns`)이 됩니다. 장바구니는 로그인하지 않아도 쓰고, 로그인하면 회원의 장바구니에 합칩니다. 주문하면 결제 없이 바로 결제된 것으로 봅니다. 받는 사람의 정보를 암호화하기 전이므로 실제 이름, 전화번호, 주소로 주문하지 않습니다. 주소와 값은 [docs/api.md](../docs/api.md)에 있습니다.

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

`fit`, `similarTo`, `boughtWith` 조건과 `sort=fitting`은 아직 만들지 않아서 400을 답합니다. 상세의 `viewerCount`와 `similarBodies`는 아직 세지 않아서 늘 `null`입니다.

사진으로 체형을 재려면 체형 분석 서버가 필요합니다. 주소는 `BODY_SERVER_URL`로 정하고(기본값 `http://localhost:8000`), 서버를 켜는 방법은 [body-3d/README.md](../body-3d/README.md)에 있습니다.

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
