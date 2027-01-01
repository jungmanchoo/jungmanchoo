# 쇼핑몰 DB

DB는 PostgreSQL 하나를 다섯 명이 같이 씁니다. 만들고 고치는 연습은 각자 컴퓨터의 DB에서 하고, 공유 DB는 합쳐진 파일로만 바꿉니다.

## 처음 켜기
Docker Desktop을 켠 뒤 `api/` 폴더에서 실행합니다. `.env`가 이미 있으면 덮어쓰지 말고 `.env.example`의 `DATABASE_URL` 줄만 옮겨 적습니다.

```bash
pnpm install
cp .env.example .env
docker compose up -d --wait
pnpm db:setup
```

PowerShell에서 "이 시스템에서 스크립트를 실행할 수 없으므로"라는 오류가 나면 `pnpm` 대신 `pnpm.cmd`를 씁니다. 예: `pnpm.cmd db:setup`

`db:setup`이 표를 만들고 연습 값을 넣습니다. 아래 명령으로 옷 두 벌이 보이면 된 것입니다.

```bash
docker compose exec db psql -U api -c "select name, price, sale_price from products"
```

화면으로 보고 싶으면 `pnpm prisma studio`를 실행합니다. DBeaver 같은 프로그램을 쓰면 주소는 `localhost`, 포트는 `5432`, 데이터베이스와 사용자는 `api`, 비밀번호는 `local-only`입니다.

값을 망가뜨렸으면 지우고 다시 만듭니다. 내 컴퓨터의 DB만 지워집니다.

```bash
docker compose down -v
docker compose up -d --wait
pnpm db:setup
```

## 지킬 것
1. **연습은 내 컴퓨터에서 합니다.** 공유 DB에서 표를 지우면 다섯 명이 다 멈춥니다. `.env`에는 공유 DB 주소를 적지 않습니다.
2. **표 하나에 값을 쓰는 서버는 하나입니다.** 읽는 것은 누구나 됩니다. 이 폴더의 표에는 쇼핑몰 서버만 씁니다. 껄룩이도 장바구니 표를 직접 고치지 않고 쇼핑몰 서버에 부탁합니다.
3. **표와 칸은 PR로만 바꿉니다.** 그 표를 읽는 사람이 보고 나서 합칩니다. DB에 직접 들어가 고치면 다른 사람은 무엇이 바뀌었는지 알 수 없습니다.
4. **합쳐진 migration 파일은 고치지 않습니다.** 틀렸으면 고치는 파일을 새로 만듭니다. 이미 실행한 DB는 옛 파일을 다시 읽지 않습니다.
5. **사진과 3D 파일은 DB에 넣지 않습니다.** 파일 저장소에 올리고 주소만 적습니다.
6. **모르는 값은 비워 둡니다.** 0이나 짐작한 값을 넣지 않습니다. 추정한 치수에는 추정했다는 표시를 남깁니다.
7. **공유 DB에는 가짜 데이터만 넣습니다.** 진짜 이름, 전화번호, 몸 치수, 비밀번호는 넣지 않습니다.

## 값을 적는 방법
| 값 | 적는 방법 | 예 |
|---|---|---|
| 이름 | 표는 여러 개를 뜻하는 영어, 칸은 snake_case | `products`, `sale_price` |
| 번호 | UUID. DB가 만들어 줍니다. 잘라서 쓰지 않습니다 | |
| 주문번호 | 사람이 읽는 짧은 번호. DB가 만들어 줍니다. 앞은 한국 날짜이고, 뒤는 날이 바뀌어도 계속 늘어납니다 | `20261225-0013` |
| 돈 | 원 단위 정수. 크롤링한 해외 옷만 원래 돈의 정수로 두고 `products.currency`에 무슨 돈인지 적습니다 | `39000` |
| 길이 | cm. 칸 이름에 cm를 붙입니다 | `height_cm` |
| 시간 | UTC(`timestamptz`) | `2026-12-25T03:00:00Z` |
| 옷 치수 | 펴 놓고 잰 단면은 `_flat`. 둘레로 받았으면 2로 나눕니다 | `waist_flat` 40 |

## 표를 바꾸는 방법
상품에 `season` 칸을 더한다면 이렇게 합니다.

1. `prisma/schema.prisma`의 `Product`에 `season String?`을 적습니다.
2. `pnpm db:change --name add_season`을 실행합니다. `migrations/`에 SQL 파일이 생기고 내 DB에 반영됩니다.
3. 생긴 SQL을 읽습니다. `DROP`이 있으면 값이 지워지니 멈추고 다시 봅니다. 칸 이름을 바꾸면 Prisma가 지우고 새로 만드는 SQL을 씁니다.
4. 두 파일을 같은 PR에 올립니다.
5. 다른 사람은 합쳐진 코드를 받고 자기 컴퓨터에서 `pnpm db:deploy`를 실행합니다. 새 파일만 반영되고 값은 남습니다. 공유 DB는 팀 서버가 스스로 반영합니다.

2번은 값이 지워질 수 있거나 확인할 것이 있으면 계속할지 물어봅니다. AI에게 맡기면 답을 못 해서 멈추니, 그때는 터미널에서 직접 실행합니다.

값이 있는 표에 꼭 채워야 하는 칸을 더하면 실패합니다. 비워도 되는 칸(`?`)으로 만들거나 기본값을 줍니다.

## 공유 DB에 반영하기
PR을 `develop`에 합치면 팀 서버가 새 `api`를 켜기 전에 백업하고 스스로 반영합니다. 따로 할 일은 없습니다. `DROP`처럼 값이 사라지거나 지금 켜진 `api`가 멈출 수 있는 SQL이 있으면 자동으로 하지 않고 멈춥니다. 기본값 없이 꼭 채워야 하는 칸도 여기에 들어갑니다. 규칙은 [`risky.mjs`](risky.mjs)에 있습니다. `UPDATE`로 값을 덮어쓰는 것과 이미 있는 표에 거는 새 제약은 걸러 내지 못하니 PR에서 봅니다.

### 자동으로 반영하지 못했을 때
합쳤는데 10분이 지나도 `api`가 바뀌지 않으면 `aws logs tail /jungmanchoo/deploy --region ap-northeast-2 --since 1h`를 봅니다. DB를 관리하는 한 사람만 아래를 합니다.

- **"값이 사라지거나 지금 버전이 멈출 수 있는 표 변경이 있어 멈춥니다":** 앱 서버에서 `sudo systemctl start jungmanchoo-backup`으로 백업하고, 아래 명령으로 직접 반영한 뒤 `sudo /srv/jungmanchoo/deploy.sh retry api`를 실행합니다. 새 `api`가 켜질 때까지 1분쯤 옛 `api`가 바뀐 표를 읽습니다.
- **"표를 바꾸지 못했습니다":** 바로 위에 까닭이 있습니다. `lock timeout`은 다른 접속이 그 표를 10초 넘게 잡고 있었다는 뜻이니, DBeaver에서 끝내지 않은 트랜잭션이 있는지 봅니다. **실패한 문장 앞의 것은 이미 반영되어 있습니다.** 그대로 다시 실행하면 이미 있는 칸이라며 또 실패합니다. DB의 표를 보고 남은 문장만 직접 실행한 다음, `DATABASE_URL='공유받은 주소' pnpm prisma migrate resolve --applied 폴더이름`으로 반영했다고 적고 `retry api`를 실행합니다.

직접 반영하는 명령은 합쳐진 코드에서 실행합니다.

```bash
git switch develop
git pull
DATABASE_URL='공유받은 주소' pnpm db:deploy
```

위 명령은 Mac 터미널이나 Git Bash에서 씁니다. PowerShell에서는 `$env:DATABASE_URL='공유받은 주소'`를 먼저 실행하고, 끝나면 창을 닫습니다. 창을 그대로 두면 다음 명령도 공유 DB로 갑니다.

처음 한 번은 다른 표가 생기기 전에 실행합니다. 다른 표가 먼저 있으면 `P3005`(DB가 비어 있지 않음) 오류로 멈춥니다. 껄룩이의 `search_products`는 `clerk` schema(DB 안의 폴더)에 따로 둡니다. 계정을 만드는 방법은 [`deploy/README.md`](../../deploy/README.md)에 있습니다.

`db:change`와 `db:setup`의 연습 값 넣기는 공유 DB 주소로 실행하면 멈추게 해 두었습니다. 직접 접속해서 쓴 SQL은 막지 못합니다.

## 운영자 정하기
운영자로 바꾸는 주소는 일부러 만들지 않았습니다. DB를 관리하는 사람이 가입한 회원의 이메일로 바꿉니다. 돌려놓을 때는 `member`로 적습니다.

```sql
UPDATE users SET role = 'operator' WHERE email = 'operator@example.com';
```

가게는 표를 따로 두지 않고 `brands`에 적습니다. 주인은 `owner_id`이고, 크롤링한 옷의 브랜드처럼 주인이 없으면 비어 있습니다.

## 표
화살표는 앞의 표 한 줄에 뒤의 표 여러 줄이 이어진다는 뜻입니다. `body_profiles`, `reviews`, `repair_reviews`만 하나씩 이어집니다. `sessions`, `guests`, `wishes`, `product_views`, `search_counts`는 그림에서 뺐습니다.

```mermaid
flowchart LR
subgraph A["회원과 체형"]
users["users<br/>회원"]
bp["body_profiles<br/>키, 몸무게"]
bm["body_measurements<br/>몸 치수"]
end
subgraph B["상품"]
brands["brands<br/>브랜드"]
products["products<br/>옷, 가격"]
pi["product_images<br/>사진 주소"]
pc["product_colors<br/>색"]
ps["product_sizes<br/>사이즈"]
gm["garment_measurements<br/>옷 치수"]
pv["product_variants<br/>색과 사이즈 조합, 재고"]
end
subgraph C["장바구니와 주문"]
cart["cart_items<br/>장바구니"]
orders["orders<br/>주문"]
ship["shipments<br/>브랜드마다 배송"]
oi["order_items<br/>주문한 옷"]
rev["reviews<br/>후기"]
ret["return_requests<br/>반품 신청"]
end
subgraph E["추천에 쓰는 기록"]
pa["product_actions<br/>보기, 담기, 사기 기록"]
mem["memories<br/>기억하는 취향"]
end
subgraph D["쿠폰과 수선"]
coupons["coupons<br/>쿠폰 종류"]
uc["user_coupons<br/>받은 쿠폰"]
rs["repair_shops<br/>수선집"]
rr["repair_reviews<br/>수선집 후기"]
end
users-->bp
users-->bm
brands-->products
products-->pi
products-->pc
products-->ps
ps-->gm
pc-->pv
ps-->pv
pv-->cart
users-->cart
users-->orders
orders-->ship
ship-->oi
pv-->oi
oi-->rev
oi-->ret
coupons-->uc
uc-->orders
rs-->orders
orders-->rr
users-->uc
users-->pa
products-->pa
oi-->pa
users-->mem
```

| 표 | 한 줄이 뜻하는 것 |
|---|---|
| `users` | 회원 한 명 |
| `sessions` | 로그인 한 번. 로그아웃하면 지웁니다 |
| `body_profiles` | 회원이 적은 키, 몸무게, 나이, 좋아하는 핏 |
| `body_measurements` | 몸 치수 하나. 줄자(`tape`)와 사진(`photo`)을 따로 적습니다. 짐작한 값은 서버가 줄 때마다 계산해서 저장하지 않습니다 |
| `brands` | 브랜드 하나 |
| `products` | 옷 한 가지. 가격은 여기 있습니다 |
| `product_colors`, `product_sizes` | 그 옷의 색 하나, 사이즈 하나 |
| `garment_measurements` | 한 사이즈의 치수 하나. 모르는 치수는 줄이 없습니다 |
| `product_variants` | 색 하나와 사이즈 하나의 조합. 재고가 여기 있습니다 |
| `product_images` | 사진 주소 하나 |
| `wishes`, `product_views` | 찜한 옷, 최근 본 옷 |
| `guests` | 로그인하지 않고 옷을 담은 손님. 30일 동안 다시 담지 않거나 로그인하면 지웁니다 |
| `product_actions` | 회원이 옷에 한 행동 한 번. 보기, 입어 보기, 담기, 사기, 반품을 할 때마다 쌓습니다 |
| `search_counts` | 한 시간 동안 어떤 말을 몇 번 찾았는지. 누가 찾았는지와 찾은 옷이 없는 말은 적지 않습니다 |
| `memories` | 손님이 "기억해 줘"를 눌러 저장한 취향 하나 |
| `cart_items` | 장바구니의 한 줄. 주인은 회원이나 `guests` 중 하나입니다 |
| `coupons`, `user_coupons` | 쿠폰 종류, 손님이 받은 쿠폰 |
| `repair_shops` | 수선집 하나. `stars`는 지어낸 값이라 읽지 않습니다 |
| `repair_reviews` | 수선집 후기 하나. 쓴 사람과 수선집은 주문에서 읽습니다 |
| `orders` | 주문 한 번. 금액과 배송지는 주문한 때의 값입니다 |
| `shipments` | 배송 한 건. 한 주문에 두 브랜드가 있으면 두 줄입니다 |
| `order_items` | 주문한 옷 하나 |
| `reviews` | 후기 하나 |
| `return_requests` | 반품 신청 하나. 신청을 취소하면 지웁니다 |

재고가 0보다 작아지거나, 파는 값이 원래 값보다 비싸거나, 원화가 아닌 옷을 판매 중으로 바꾸거나, 주문 금액의 합이 안 맞으면 DB가 저장을 거절합니다.

서로 이어진 값이 맞는지 DB가 모두 보지는 못합니다. 아래 다섯 가지는 쇼핑몰 서버가 확인하고, 그 API를 만들 때 테스트로 넣습니다.
- 주문한 옷의 브랜드가 `shipments`의 브랜드와 같습니다.
- 후기는 그 옷을 산 사람만 씁니다.
- 후기의 상품이 주문한 상품과 같습니다.
- 수선집 후기는 수선한 옷을 받은 주문에만 씁니다.
- 행동 기록의 회원이 그 옷을 주문한 회원과 같습니다.

## 껄룩이와 추천이 쓰는 값
껄룩이 서버는 이 표에 직접 쓰지 않고 쇼핑몰 서버의 주소를 부릅니다.

- **행동 기록(`product_actions`)**: 로그인한 회원만 남깁니다. DB에는 한 일만 적고, 점수는 추천 코드가 계산합니다. 산 옷과 반품한 옷에는 `order_item_id`를 꼭 적습니다. 반품이 있으면 사기 점수를 뺍니다. 두 벌 가운데 한 벌만 반품해도 다 뺍니다. 주문이 취소됐으면 사기를 세지 않습니다. 얼마나 오래 둘지는 아직 정하지 않았습니다.
- **최근 본 옷(`product_views`)과 다른 점**: `product_views`는 옷마다 마지막에 본 시각 하나만 있고, `product_actions`는 볼 때마다 한 줄이 쌓입니다. 손님이 옷을 보면 두 곳에 다 적습니다.
- **기억하는 취향(`memories`)**: 손님이 "기억해 줘"를 누를 때만 저장합니다. 대화는 껄룩이 서버의 메모리에만 두고 DB에 넣지 않습니다. 한 손님에게 같은 문장은 한 줄만 있습니다. 문장은 100자까지입니다.
- **바뀐 가격과 재고(`products.updated_at`)**: 옷, 색, 사이즈, 치수, 사진, 재고 중 하나라도 바뀌면 DB가 시각을 새로 적습니다. 껄룩이 서버는 이 시각이 바뀐 옷만 받아 갑니다. 브랜드 이름과 후기 수가 바뀔 때는 이 시각이 그대로입니다. 옷을 지우면 바뀐 것을 알릴 줄도 사라지니, 그만 파는 옷은 지우지 않고 `status`를 바꿉니다.

주문에서 재고를 줄일 때는 고칠 `product_variants`를 `product_id`, `id` 순서로 먼저 모두 잡고 줄입니다. 재고를 고치면 DB가 그 상품(`products`)도 잡기 때문에, 한 줄씩 잡거나 순서가 다르면 두 주문이 서로 기다리다가 한쪽이 오류로 멈춥니다(`deadlock detected`).

## 아직 없는 표
- 옷 3D 파일과 만드는 상태: 3D 담당이 정해지면 더합니다.
- 뜻으로 찾는 검색 값: AI 서버에서 정합니다.
- 브랜드 소개와 배너, 브랜드 찜, 쿠폰을 만든 가게: 판매자와 운영자 API를 만들 때 더합니다.
- 설정, 알림, 재입고 기다리기, 친구: 그 API를 만들 때 더합니다.
- 반품, 질문, 옷장, 룩로그, 선물, 판매자 서류, 정산, 신고: 그 API를 만들 때 같은 PR에서 더합니다.
