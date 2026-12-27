# 껄룩이 서버 (clerk)

손님의 말을 알아듣고 옷을 찾아 주는 AI 점원의 서버입니다. NestJS, TypeScript를 씁니다. 옷을 찾고, 손님 몸에 맞는 사이즈를 재고, 상품 정보를 읽어 답합니다. 가입, 장바구니, 주문은 쇼핑몰 서버(`api/`)의 일입니다.

## 실행
Node.js 22(22.22.3 이상), 24(24.15.0 이상), 26 이상 중 하나와 pnpm, Docker가 필요합니다. 아래 명령은 `clerk/` 폴더에서 실행합니다.

```bash
pnpm install
cp .env.example .env      # LLM_API_KEY를 적습니다
docker compose up -d      # PostgreSQL(pgvector), 5433번 포트
pnpm load sample          # 화면의 예시 옷 72벌을 넣습니다
pnpm dev
```

다른 터미널에서 말을 걸어 봅니다.

```bash
curl -N localhost:4100/clerk/messages -H 'content-type: application/json' \
  -d '{"conversationId":"11111111-1111-4111-8111-111111111111","text":"이거 저한테 맞아요?","page":{"path":"/products/slacks","productId":"slacks","visibleProductIds":[]}}'
```

### 화면과 잇기
화면의 `web/.env.local`에 `NEXT_PUBLIC_CLERK_URL=http://localhost:4100`을 적고 화면을 다시 켭니다. 이 서버의 `.env`에서는 `EXAMPLE_SHOPPER=guest`로 바꿉니다. 화면은 손님의 치수를 이 서버에 보내지 않으므로, `body`로 두면 화면은 "XS가 맞아요", 껄룩이는 "M이 맞아요"처럼 서로 다른 사이즈를 말합니다. 쇼핑몰 서버(`api/`)도 함께 켤 때는 `EXAMPLE_SHOPPER`를 비우고 `SHOP_API_URL`을 적습니다. 그러면 `GET /me`로 손님과 저장한 치수를 읽습니다.

### 진짜 옷 넣기
크롤링한 옷은 `crawl.db`를 받아 넣습니다. 다른 회사의 상품 정보이므로 레포에 올리지 않습니다. 넣을 때마다 표를 새로 만들어 앞의 옷은 지워집니다. 말이 안 되는 값(허리 390cm, 가격 0원)이 있는 옷은 까닭을 알리고 뺍니다.

```bash
pnpm load ~/Downloads/crawl.db ~/Downloads/"사진 보고 채운 값.json"
```

두 번째 파일은 사진을 보고 채운 색과 느낌이며, 없어도 됩니다.

#### 함께 쓰는 DB에 넣기
배포한 화면은 쇼핑몰의 상품 번호(UUID)를 쓰므로 `--shop`을 붙여 넣습니다. 쇼핑몰에서 팔고 있는(`selling`) 상품과 원래 쇼핑몰, 상품 번호가 같은 옷만 그 UUID와 판매가로 넣고, 품절은 크롤링한 값이 아니라 쇼핑몰의 상태를 따릅니다. 뺀 옷과, 팔고 있는데 넣지 못한 상품은 까닭과 함께 보여 줍니다.

`.env.shared` 파일에는 함께 쓰는 DB의 `DATABASE_URL` 한 줄만 적고 `chmod 600 .env.shared`를 실행합니다. git은 이 파일을 올리지 않습니다. 계정은 `clerk`를 씁니다. 다른 계정으로 넣으면 옷 표가 `public`에 생겨 껄룩이가 읽지 못합니다. `EMBED_`로 시작하는 값은 `.env`에서 읽고, `EMBED_API_KEY`가 비어 있으면 넣지 않습니다.

```bash
pnpm build && node --env-file=.env.shared dist/garments/load-main.js --shop ~/Downloads/crawl.db ~/Downloads/"사진 보고 채운 값.json"
```

상품(판매가, 판매 상태, 새 상품)이 바뀌면 다시 넣습니다. 쇼핑몰의 상품 표가 있는 DB에는 `--shop` 없이 넣을 수 없습니다.

### AI 바꾸기
`.env`의 `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` 세 줄만 바꿉니다. OpenAI 방식(Chat Completions)과 도구 부르기를 지원하면 됩니다. 주소는 [`.env.example`](.env.example)에 있습니다. Claude도 이 방식으로 부를 수 있지만, Anthropic은 시험용이라고 안내합니다. 실제 서비스에서 Claude를 쓰려면 `src/llm.ts`를 Claude의 API로 바꾸는 것이 좋습니다.

## 확인
PR을 올리기 전에 세 명령이 오류 없이 끝나는지 봅니다. AI 키, Docker, 크롤링한 옷 없이도 돌아갑니다.

```bash
pnpm typecheck
pnpm test
pnpm build
```

모델이나 `src/agent.ts`의 지시문을 바꿨으면 답의 품질도 잽니다. `.env`의 AI를 실제로 부르므로 요금이 들고, DB에 든 옷으로 채점합니다.

```bash
pnpm score ~/Downloads/crawl.db    # 파일을 빼면 사진 채점을 건너뜁니다
pnpm score speed                  # 속도만 잽니다. 고치기 전과 뒤를 번갈아 견줄 때 씁니다
```

끝낼 때 0은 모두 통과, 1은 기준 미달, 2는 재지 못한 것이 있다는 뜻입니다.

## 화면과 주고받는 값
기준은 화면의 [`agent-contract.ts`](../web/src/features/clerk/agent-contract.ts)이고, 서버의 [`src/contract.ts`](src/contract.ts)가 같은 모양입니다. `POST /clerk/messages`로 말을 받고 SSE로 답합니다.

- 답은 반드시 `{"type":"done"}`이나 `{"type":"error","code","message"}` 하나로 끝납니다. 둘 다 없이 끊기면 연결이 끊긴 것입니다.
- 오래 걸리면 10초마다 `working`을 보냅니다. 화면은 마지막 이벤트를 받은 때부터 20초를 셉니다.
- 같은 대화에서 새로 말하면 앞의 답은 `REPLACED` 오류로 끝납니다.
- `conversationId`는 화면이 `crypto.randomUUID()`로 만듭니다. 로그인하지 않은 손님의 대화는 이 번호로만 구별하므로 다른 모양은 받지 않습니다.
- 로그인 쿠키가 필요하므로 화면은 `credentials: "include"`로 부릅니다. 배포할 때 두 서버를 같은 도메인 아래 둡니다.

| 오류 | 언제 |
|---|---|
| `BAD_REQUEST` (400) | 보낸 값이 약속과 다름. `details`에 틀린 칸이 있음 |
| `UNSUPPORTED_MEDIA_TYPE` (415) | JSON이 아님 |
| `TOO_MANY_REQUESTS` (429) | 한 IP에서 한꺼번에 10번이나 1분에 60번을 넘겨 말함 |
| `REPLACED` | 같은 대화에 새 말이 옴 |
| `PHOTO_REFUSED` | 사진을 받을 수 없음(허락하지 않은 주소, 5MB 초과, 사진이 아님) |
| `TOO_SLOW` | 60초 안에 답하지 못함 |
| `CLERK_FAILED` | DB가 답하지 않음. 까닭은 로그에 남음. AI가 답하지 않는 것은 오류로 끝내지 않음("AI를 부르지 않는 답") |

## AI를 부르지 않는 답
AI는 손님이 자유롭게 한 말과 사진을 알아듣는 데만 씁니다. 나머지는 코드가 답해서 빠르고, AI가 멈춰도 됩니다.

- **글이 정해진 단추:** "저한테 맞아요?", "두꺼워요?", "비슷한 옷 보여 줘"처럼 화면이 주는 단추는 글 전체를 표(`src/fixed.ts`)와 견줘 바로 답합니다. 맞는 옷이 하나도 없으면 AI가 이어받습니다. 화면에서 단추의 글을 바꾸거나 더하면 `src/fixed.spec.ts`가 실패하니 표도 고칩니다.
- **분명한 첫 말:** "검은색 바지"나 "이거 저한테 맞아요?"처럼 규칙(`src/search/plain.ts`)으로도 뜻이 분명한 말로 대화를 시작하면 바로 답합니다. 맞는 옷이 하나도 없으면 AI가 이어받습니다. 이어지는 말은 앞에서 말한 색이나 값을 알아야 해서 AI가 먼저 답합니다.
- **도구를 쓴 뒤의 말:** 옷을 찾으면 쓴 조건과 벌 수를, 소재, 두께, 신축성, 안감, 허리 밴딩, 세탁은 적힌 그대로 코드가 말합니다. 옷이 하나도 없거나, 후기와 상품 설명처럼 간추려야 하는 글이면 AI가 이어서 답합니다.
- **AI가 오류를 낼 때:** 이어지는 말도 뜻이 분명하면 규칙으로 답하고, "지금은 간단한 말만 알아들을 수 있어요"라고 알립니다. 나머지는 답하기 어렵다고 하고 AI 없이 답할 수 있는 단추를 줍니다.
- **AI가 늦을 때:** 이어지는 말 가운데 뜻이 분명한 말은 10초가 지나면 규칙으로 답합니다. 나머지는 60초까지 기다립니다.

## 답이 걸린 시간 보기
답 하나가 끝날 때마다 로그에 한 줄이 남습니다. 차례대로 답한 방법, 첫 말까지와 끝까지 걸린 시간, AI를 부른 횟수, 어떻게 끝났는지입니다. 손님의 말과 치수는 남기지 않습니다.

```
답함: AI, 첫 말 1.8초, 끝 1.9초, AI 1번, done
```

- **답한 방법:** `단추`, `규칙`, `AI`, `AI 대신 규칙`(AI가 멈추거나 늦어서 규칙으로 답했거나 사과함)
- **끝:** `done`, 오류의 `code`, `끊김`(손님이 화면을 닫음)
- 팀 서버에서는 앱 서버에 SSH로 들어가 `grep '답함' /var/log/jungmanchoo/jungmanchoo-clerk.log`로 봅니다.

## 지키는 것
- 사이즈와 "적혀 있지 않아요"는 AI가 아니라 코드가 문장까지 만듭니다. AI가 사이즈를 직접 말하거나, 확인하지 않은 가격, 세탁, 배송 이야기를 하면 그 문장을 뺍니다(`src/guard.ts`).
- 맞는 사이즈의 규칙은 화면의 `web/src/features/fit/fit-rules.ts`와 같습니다. 한쪽을 고치면 테스트가 실패하니 함께 고칩니다.
- 손님의 몸 치수, 이름, 쿠키는 AI에게 보내지 않습니다. 다만 "허리가 1cm 남아요" 같은 사이즈 답은 이어지는 대화를 알아듣도록 대화 기록으로 보냅니다. 쿠키는 쇼핑몰 서버의 `GET /me`에만 넘깁니다.
- 맞춤 추천을 끈 손님(`personalized: false`)에게는 추천할 때 치수, 성별, 취향을 쓰지 않습니다. 손님이 "저한테 맞아요?"라고 직접 물었을 때만 재 줍니다.
- 담기와 판매자에게 묻기는 단추만 보여 줍니다. 담기는 손님이 말하거나 화면에서 고른 색으로, 밑단을 줄이지 않고 담습니다. 결제는 하지 않습니다.

## 아직 안 된 것
- 대화는 서버 메모리에만 있어, 서버를 껐다 켜면 잊습니다.
- 크롤링한 옷에는 장바구니에 담을 색 이름과 세탁, 후기가 없습니다. 색 이름이 없는 옷은 담기 단추 대신 상품 화면을 열어 줍니다.
