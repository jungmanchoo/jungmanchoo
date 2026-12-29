# 2026-12-29 피팅룸 화면에 남은 어긋난 조사 고치기

브랜치: `fix/web-fitting-josa`

## 증상
피팅룸 화면에 "S은 허리가 1.5cm 작아 조여요", "추천 사이즈는 M예요", "가슴가 몸과 거의 같아요" 같은 문장이 남아 있습니다. PR 498 리뷰에서 무헌이 찾았습니다. 498의 기록(`2026-12-29-web-josa.md`)에 `web/public/fitting/`에서 "어긋나는 문장을 찾지 못했습니다"라고 적은 것은 틀려서, 그 줄도 고쳤습니다.

## 바꾼 것
| 파일 | 전 | 후 |
|---|---|---|
| `phones.html` | "S은", "XS은", "78는", "100는" | "S는", "XS는", "78은", "100은" |
| `phones.html` | 누르는 곳 뒤에 늘 "를" | 받침을 보고 "을"이나 "를" |
| `webcam_tryon.html` | "추천 사이즈는 M예요", "입을 수 있는 사이즈는 L예요" | "M이에요", "L이에요" |
| `webcam_tryon.html` | "가슴가 몸과 거의 같아요" | "가슴이 몸과 거의 같아요" |
| `webcam_tryon.html` | "맨투맨 원단로 바꿔 본 모습" | "맨투맨 원단으로 바꿔 본 모습" |
| `answer-question.ts` | "면과 스판예요" | "면과 스판이에요" |

- `webcam_tryon.html`은 이미 있던 `josa`를 씁니다. `phones.html`의 `josa`는 같은 것으로 바꿨습니다.
- `answer-question.ts`가 쓰는 `statement`를 `fit-words.ts`에 더했습니다. 받침을 보는 `hasFinal`은 있던 것입니다.

## 확인
- `web/`에서 `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:pages`가 통과했습니다.
- 두 화면의 `josa`를 따로 돌려 S, XS, M, L, XL, XXL, FREE, 30, 78, 82, 95, 100, 110과 원단 이름 다섯 개를 봤습니다.
- `phones.html`은 3D 파일이 내 컴퓨터에 없어, 지어낸 치수를 넣고 아바타 없이 문장만 화면으로 봤습니다.
- `webcam_tryon.html`과 껄룩이 답의 문장은 실제 화면에서 보지 못했습니다.
