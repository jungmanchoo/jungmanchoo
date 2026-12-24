# 쇼핑몰 서버 (api)

떼껄룩의 쇼핑몰 서버입니다. NestJS, TypeScript를 씁니다. 지금은 상태 확인 주소와 공통 오류 모양만 있고, DB에는 아직 연결하지 않습니다.

## 실행
Node.js 22(22.22.3 이상), 24(24.15.0 이상), 26 이상 중 하나와 pnpm이 필요합니다. 아래 명령은 `api/` 폴더에서 실행합니다.

```bash
pnpm install
cp .env.example .env
pnpm dev
```

http://localhost:4000/health 를 열어 `{"status":"ok"}`가 보이면 됩니다.

PostgreSQL이 필요하면 Docker로 켭니다. `docker compose down`으로 끄고, 데이터까지 지우려면 `docker compose down -v`를 씁니다.

```bash
docker compose up -d
```

## 확인
PR을 올리기 전에 세 명령이 오류 없이 끝나는지 봅니다.

```bash
pnpm typecheck
pnpm test
pnpm build
```

## 오류를 답하는 방법
모든 오류는 `src/error.filter.ts`가 `{ code, message, details }`로 바꿉니다. 화면이 구분해야 하는 오류는 `code`와 `message`를 함께 정합니다. 하나라도 빠지면 정한 `code`가 쓰이지 않습니다.

```ts
throw new HttpException({ code: "ORDER_NOT_FOUND", message: "없는 주문이에요." }, 404);
```

`code`를 정하지 않은 500번대 오류는 내용을 로그에만 남기고, 화면에는 "잠시 뒤에 다시 해 주세요."라고 답합니다.
