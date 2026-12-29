# 2026-12-28 화면의 "까닭"을 "이유"로 바꾸기

브랜치: `fix/web-reason-word`

## 바꾼 것
손님, 판매자, 운영자에게 보이는 "까닭"을 모두 "이유"로 바꿨습니다. 옛말처럼 들려서입니다.
- 판매자의 주문 취소: "취소하는 이유"(`cancel-form.tsx`), 비운 채 보냈을 때 쇼핑몰 서버의 안내(`seller-shipments.controller.ts`)
- 손님의 반품: 거절된 반품을 운영자에게 부탁하는 안내(`item-return.tsx`)
- 운영자의 회원: "멈추는 이유", "멈춘 이유"(`more-pages.tsx`)
- 화면 모아 보기의 설명(`screens-page.tsx`)

## 그대로 둔 것
- 사이즈 비교와 웹캠 화면(`web/public/fitting`, `fitting-page.tsx`)은 PR #464에서 바꿉니다.
- 화면에 나오지 않는 주석, 테스트 이름, 문서는 바꾸지 않았습니다.

## 확인
- `web/`에서 `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:pages`가, `api/`에서 `pnpm typecheck`, `pnpm build`가 통과했습니다.
- 내 컴퓨터의 쇼핑몰 서버에 이어 판매자의 "취소하는 이유"를 봤습니다.
- 못 한 것: `api/`의 `pnpm test`는 컨테이너가 없는 환경이라 돌리지 못했습니다. 이 문구를 견주는 테스트는 없고, GitHub 검사에서 돌아갑니다.
- 못 본 것: 반품 부탁, 운영자의 회원 화면, 팀 서버
