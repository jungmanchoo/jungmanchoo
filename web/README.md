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

둘은 따로 켜고 끕니다. 껄룩이만 이을 때는 껄룩이 서버의 `EXAMPLE_SHOPPER`를 `guest`로 둡니다. 까닭은 [`clerk/README.md`](../clerk/README.md)에 있습니다.

## 확인
PR을 올리기 전에 두 명령이 오류 없이 끝나는지 봅니다. 자동 테스트는 아직 없습니다.

```bash
pnpm typecheck
pnpm build
```

## 폴더
- `src/app/`: 주소마다 파일이 하나씩 있습니다. 화면의 내용은 `src/features/`에 둡니다.
- `src/app/globals.css`: 색, 글꼴처럼 모든 화면이 함께 쓰는 모양입니다.
