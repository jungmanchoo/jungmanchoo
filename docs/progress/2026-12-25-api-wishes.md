# 2026-12-25 찜 주소 추가

브랜치: `feature/api-wishes`. `feature/api-products` 위에서 만들었습니다.

## 바꾼 것
- `GET /me/wishes`, `PUT /me/wishes/:productId`, `DELETE /me/wishes/:productId`를 만들었습니다.
- `docs/api.md`에 찜 목록의 순서와, 그만 파는 옷이 빠진다는 것을 적었습니다.

## 까닭
- 그만 파는 옷은 상세가 404라서 목록에 두면 눌러도 열리지 않습니다. 찜은 지우지 않으므로 다시 팔면 목록에 돌아옵니다.

## 남은 것
- 브랜드 찜(`/me/brands`)은 저장할 표가 없어서 만들지 않았습니다.
- 화면은 아직 이 서버에 연결하지 않았습니다.

## 확인
- `pnpm typecheck`, `pnpm test`, `pnpm build`가 통과했습니다. 찜 테스트는 `api/src/wishes/wishes.spec.ts`에 있습니다.
