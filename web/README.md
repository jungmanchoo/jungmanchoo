# 화면 (web)

떼껄룩의 손님, 판매자, 운영자 화면입니다. Next.js, TypeScript, Tailwind를 씁니다.

## 실행
Node.js 22 이상과 pnpm이 필요합니다. 아래 명령은 `web/` 폴더에서 실행합니다.

```bash
pnpm install
pnpm dev
```

브라우저에서 http://localhost:3000 을 엽니다.

## 확인
PR을 올리기 전에 두 명령이 오류 없이 끝나는지 봅니다. 자동 테스트는 아직 없습니다.

```bash
pnpm typecheck
pnpm build
```

## 폴더
- `src/app/`: 주소마다 파일이 하나씩 있습니다. 화면의 내용은 `src/features/`에 둡니다.
- `src/app/globals.css`: 색, 글꼴처럼 모든 화면이 함께 쓰는 모양입니다.
