# 화면(web)의 지금 상태

- **기준:** 2026-12-25, `develop`의 `fb15244`
- **확인:** GitHub Actions에서 typecheck와 build가 통과했습니다. [V] (실행 번호 51728607075)

## 상태
- 손님, 판매자, 운영자 화면이 있습니다. [V] (`src/app/`, 화면 목록은 `/screens`)
- `NEXT_PUBLIC_API_URL`이 비어 있으면 브라우저 안의 연습 서버가 답합니다. [V] (`src/api/client.ts:5`)
- 껄룩이는 `NEXT_PUBLIC_CLERK_URL`을 씁니다. 비어 있으면 AI가 아니라 낱말 규칙이 답합니다. [V] (`src/features/clerk/agent-client.ts:5`)

## 다음 할 일
- 서버를 붙일 때 바꿀 코드는 `docs/api.md` 15번에 있습니다.

## 남은 문제
- 자동 테스트는 핏 규칙(`pnpm test`)과 화면이 열리는지(`pnpm test:pages`)만 봅니다. 눌러서 되는 동작은 확인하지 않습니다. [V] (`test/`)
- "딱 맞음"으로 볼 여유(cm)를 팀이 아직 정하지 않았습니다. 지금 값은 임시입니다. [V] (`src/features/fit/fit-rules.ts:26`)

## 사람이 확인하지 않은 것
- 이 문서를 처음 쓸 때 화면을 켜 보지 않았습니다. 손으로 확인한 기록이 있는지는 모릅니다. [?]
