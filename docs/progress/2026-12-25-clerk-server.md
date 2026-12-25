# 2026-12-25 껄룩이 서버 추가

브랜치: `feature/llm-start`, 이슈: #40

## 바꾼 것
- `clerk/`: 손님의 말을 받아 옷을 찾고, 사이즈를 재고, 상품 정보를 읽어 SSE로 답하는 서버를 만들었습니다. 켜는 방법은 `clerk/README.md`, 지금 상태는 `clerk/HANDOFF.md`에 있습니다.
- 담기와 입어 보기 단추가 손님이 말한 색, 상품 화면에서 고른 색(`colorName`) 순서로 나옵니다. 둘 다 없으면 색마다 담기 단추를 보여 줍니다.
- 담기 단추는 밑단을 줄이지 않고 담습니다. 입어 보기는 줄인 모습으로 보여 줍니다.
- GitHub Actions가 `clerk/`의 typecheck, test, build도 확인합니다.
- `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `docs/WORKFLOW.md`, `docs/HANDOFF.md`에 `clerk/`를 더했습니다.

## 까닭
- 화면의 껄룩이는 정해 둔 낱말 규칙으로 답해서 이어지는 말이나 다르게 한 말을 알아듣지 못합니다.
- 작은 모델은 사이즈와 가격을 지어내기도 합니다. 그래서 AI는 말을 알아듣고 도구를 고르는 일만 하고, 숫자와 사이즈 문장은 코드가 만듭니다.
- 밑단을 줄이면 교환과 반품이 안 됩니다. 화면의 연습 규칙과 똑같이 줄이지 않고 담게 했습니다.

## 사람이 정한 것
`clerk/HANDOFF.md`의 D-clerk-01부터 D-clerk-04까지입니다. 화면과 주고받는 값은 준호와 소망이 정했고 `web/src/features/clerk/agent-contract.ts`가 기준입니다.

## 확인
- `clerk/`에서 `pnpm typecheck`, `pnpm test`, `pnpm build`가 통과했습니다.
- 예시 옷 72벌과 로컬 모델(Gemma 4 E4B)로 켜서 `README.md`의 명령으로 말을 걸었습니다. 답이 오고 `done`으로 끝났습니다.
- 상품 화면에서 블랙을 고른 것으로 보내고 "저한테 맞는 걸로 담아 줘"라고 하면 "블랙 M 담기"와 "블랙 M 입어 보기"만 나왔습니다.

## 확인하지 못한 것
- 실제로 쓸 모델의 품질과 속도. 로컬 모델로는 품질 기준 8개 가운데 5개가 미달입니다(`clerk/HANDOFF.md`).
- 화면, 진짜 `GET /me`와 이은 상태
