# 2026-12-26 판매자가 이유를 적어 반품을 거절하기, 서버

브랜치: `feature/api-return-refusal`
먼저 합칠 것: `feature/api-seller-orders`

## 정한 것
- 판매자는 이유를 적으면 반품을 거절할 수 있습니다. 손님은 받아들일 수 없으면 운영자에게 확인을 부탁합니다(2026-12-26 소망).
- 운영자에게는 한 번만 부탁할 수 있고, 운영자가 정하면 아무도 바꾸지 못합니다.

## 바꾼 것
- `return_requests`에 `refusal`, `dispute`, `settled_at`을, `return_status`에 `refused`, `disputed`를 더했습니다. 합치기 전에 공유 DB에 `pnpm db:deploy`를 먼저 실행합니다. 지우는 칸은 없습니다.
- `POST /returns/:id/dispute`, `GET /ops/returns`, `PATCH /ops/returns/:id`를 만들고, `PATCH /seller/returns/:id`가 거절을 받습니다.

## 확인
- `api/`에서 `pnpm typecheck`, `pnpm test`, `pnpm build`가 통과했습니다.
- 빈 DB에 migration을 모두 반영하면 `schema.prisma`와 같습니다.

## 남은 것
- 거절할 수 있는 이유와 반품 기간은 막지 않습니다. 팀이 정하면 막습니다.
