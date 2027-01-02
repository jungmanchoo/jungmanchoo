# 떼껄룩 API 명세

화면과 서버가 주고받는 주소와 값입니다. 코드와 이 문서가 다르면 먼저 물어보고, 값을 바꿀 때는 이 문서도 같은 PR에서 고칩니다.

- 주소 앞의 `*`는 `develop`의 화면이 이미 부르는 주소입니다. 나머지는 화면을 보고 새로 정한 초안입니다.
- 3D는 [12번](#12-3d)에 있습니다.
- 아직 안 정한 것은 [14번](#14-아직-안-정한-것), 지금 화면 코드에서 바꿔야 하는 것은 [15번](#15-화면-코드에서-바꿀-것)에 모았습니다.

| 번호 | 내용 | 서버 담당 |
|---|---|---|
| 1 | 공통 약속 | |
| 2~9 | 회원, 상품, 장바구니와 주문, 반품과 후기, 옷장, 함께 쓰기, 판매자, 운영자 | 소망 |
| 10 | 껄룩이 | 준호 |
| 11 | 체형 분석 | 무헌 |
| 12 | 3D | 은기 (옷 사진과 치수 DB는 동환) |
| 13 | 파일 올리기 | 소망 |

## 1. 공통 약속

- 내 컴퓨터에서는 `http://localhost:4000`, 배포한 서버에서는 화면 주소 뒤에 `/api`를 붙입니다.
- 번호는 UUID, 돈은 원 단위 정수, 길이는 cm입니다. 시각은 UTC(`2026-12-25T03:00:00.000Z`), 날짜만 있으면 `2027-01-08`입니다.
- 모르는 값은 `null`입니다. 0이나 빈 글자로 채우지 않습니다.
- 로그인은 쿠키로 합니다. 화면은 모든 요청에 `credentials: "include"`를 붙입니다. 쿠키에는 `HttpOnly`, `Secure`, `SameSite=Lax`를 붙입니다. 화면 주소가 `http`인 내 컴퓨터에서만 `Secure`를 뺍니다. 쿠키 이름은 `session`이고 30일 동안 로그인이 유지됩니다.
- `GET`이 아닌 요청에는 보낼 값이 없어도 `Content-Type: application/json`을 붙입니다. 없으면 415입니다.
- 돈을 내는 주문에는 `Idempotency-Key` 헤더를 붙입니다. `POST /orders`, `/repairs`, `/gifts`입니다. 없으면 400 `BAD_REQUEST`입니다.
- 영어로 정한 값(`paid`, `snug` 등)은 화면에서 한국어로 바꿔 보여 줍니다.

목록은 모두 이 모양입니다. `limit`은 안 보내면 12, 최대 50입니다. 다음 쪽은 받은 `nextCursor`를 `cursor`에 그대로 넣어 부릅니다. `null`이면 끝입니다.

```ts
type Page<T> = { items: T[]; nextCursor: string | null; total: number };
type ApiError = { code: string; message: string; details?: unknown };
```

`message`는 손님에게 그대로 보여 줄 수 있는 말로 적습니다. 어디서나 나올 수 있는 오류는 아래와 같고, 나머지는 각 주소에 적었습니다.

| 상태 | code | 언제 |
|---|---|---|
| 400 | `BAD_REQUEST` | 값이 틀림. `details`에 틀린 칸 |
| 401 | `UNAUTHENTICATED` | 로그인 안 함 |
| 403 | `FORBIDDEN` | 내 것이 아니거나 권한이 없음 |
| 404 | `NOT_FOUND` | 없는 주소나 번호 |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | 보낸 값이 JSON이 아님 |
| 500 | `INTERNAL_SERVER_ERROR` | 서버 문제 |

NestJS의 기본 401은 `UNAUTHORIZED`로 나갑니다. 서버에서 `UNAUTHENTICATED`를 직접 적어야 합니다.

## 2. 회원

```
POST  /auth/signup     { email, password, name, taste }  가입하고 바로 로그인 (201, Me)
POST  /auth/login      { email, password }               Me
POST  /auth/logout                                       204
GET   /me                                                Me
PATCH /me              { name?, taste?, personalized? }  Me
PUT   /me/body         BodyProfileInput                  BodyProfile
POST  /me/body/photos  { front, side }                   BodyProfile
POST  /me/body/photos/queue  { front, side }             PhotoQueue (202)
GET   /me/body/photos/queue                              PhotoQueue
GET   /me/body/model                                     BodyModel
GET   /me/settings                                       Settings
PATCH /me/settings     Settings에서 바꿀 칸만              Settings
```

- 가입: 이미 있는 이메일이면 409 `EMAIL_TAKEN`. 비밀번호는 8자부터 100자, 이름은 20자까지입니다. `taste`는 건너뛰면 `null`입니다.
- 로그인: 이메일이나 비밀번호가 틀리면 401 `WRONG_LOGIN`. 어느 쪽이 틀렸는지는 알려 주지 않습니다.
- 가입과 로그인은 두 명씩 처리하고 나머지는 온 순서대로 기다립니다. 처리 중이거나 기다리는 사람이 500명이면 그다음 사람에게 429 `TOO_MANY_REQUESTS`를 답합니다.
- 체형은 가입한 뒤 `PUT /me/body`로 따로 보냅니다. 건너뛰면 `bodyProfile`이 `null`입니다.
- 서버는 `body`에서 `measuredParts`에 있는 부위만 직접 잰 값으로 저장합니다. 나머지 부위의 숫자는 쓰지 않습니다. 화면이 받은 값을 그대로 다시 보내도 사진으로 잰 값이 바뀌지 않습니다.
- `info`의 네 값(성별, 키, 몸무게, 나이) 가운데 하나라도 바뀌면 사진으로 잰 값과 `photoOnly`를 모두 지웁니다. 사진 치수는 그 네 값을 함께 써서 구한 값이기 때문입니다. `preference`나 직접 잰 값만 바꾸면 남습니다.
- `measuredParts`에서 빠진 부위는 직접 잰 값을 지웁니다.
- 답의 `body`는 부위마다 직접 잰 값, 사진으로 잰 값, 키와 몸무게로 짐작한 값 순서로 먼저 있는 것을 줍니다. 짐작한 값은 서버가 계산합니다. 화면의 `estimateBody`와 같은 식이고, 어깨와 둘레는 체형 분석 서버(`body-3d/`)가 사진 없이 짐작하는 식입니다. 다리 안쪽 길이는 키의 0.45배입니다.
- `shoulderCm`은 양쪽 어깨뼈 바깥쪽 끝 사이를 곧게 잰 너비입니다. 옷의 어깨너비와 견줄 때는 4cm를 더합니다.
- 키는 130~210cm, 몸무게는 30~180kg, 나이는 14~100세(정수)만 받습니다. 직접 잰 치수는 15~250cm만 받습니다. `body.heightCm`은 쓰지 않고 `info.heightCm`을 저장합니다.
- `personalized`가 `false`면 추천에 치수를 쓰지 않습니다.
- `POST /me/body/photos`는 저장된 `info`와 사진 두 장을 11번의 체형 분석 서버로 보내고, `photoParts`에 있는 부위만 `photo`로 저장합니다. 직접 잰 값(`measuredParts`)과 짐작한 값은 그대로 두고, `photoParts`에 없는 부위의 옛 `photo` 줄도 그대로 둡니다. 답은 200이고 `BodyProfile`입니다.
- 다리 안쪽 길이는 `inseam` 부위에 `photo`로 저장합니다. 팔 길이, 허벅지둘레, 윤곽, 팔다리 너비는 `body_profiles`의 `photo_only`에 `{ info, armLengthCm, thighGirthCm, outline, limbWidths }`로 저장하고, 사진을 다시 잴 때마다 통째로 바꿉니다. `photoParts`에 없는 팔과 허벅지는 짐작한 값이라 `null`로 저장합니다.
- `photoParts`에는 지금 네 부위와 `inseamCm`만 들어갑니다. `measuredParts`에 `armLengthCm`이나 `thighGirthCm`을 보내면 400입니다. `photoOnly`의 `thighGirthCm`은 지금은 늘 `null`입니다.
- `photo_only`에 저장된 `info`가 지금과 다르거나 저장된 값이 읽히지 않으면 답의 `photoOnly`는 모두 `null`입니다. 사진을 보낸 적이 없어도 모두 `null`입니다. 팔다리 너비가 생기기 전에 사진을 보낸 손님은 `limbWidths`만 `null`이고, 사진을 다시 보내면 채워집니다.
- 본문은 5MB까지 받습니다. 화면이 사진의 긴 쪽을 1600px로 줄여 보냅니다. `front`와 `side`는 base64나 data URL이고 빈 문자열이면 400입니다.
- 체형 서버의 400, 413, 422는 그 상태와 `code`, `message`, `details`를 그대로 답합니다. 사진의 문제와 키, 나이 같은 범위는 11번에 있습니다.
- 체형 서버에 닿지 못하거나 차례가 된 뒤 60초 안에 답이 없으면 503 `BODY_SERVER_UNAVAILABLE`입니다. 400, 413, 422가 아닌 다른 상태나 답의 모양이 틀려도 503입니다. 이때 까닭만 `unreachable`, `bad_status`, `bad_shape` 가운데 하나로 로그에 `warn`을 남기고 치수와 사진은 남기지 않습니다.
- 사진은 저장하지 않습니다. 사진과 치수는 로그에 남기지 않습니다.
- 사진은 온 순서대로 한 명씩 잽니다. `POST /me/body/photos`는 차례를 기다려 다 잰 뒤에 답하고, 재는 사람까지 줄에 셋이 있으면 바로 429 `TOO_MANY_REQUESTS`입니다. 기다리다 요청이 끊기면 줄에서 빠집니다.
- `POST /me/body/photos/queue`는 줄에 넣고 바로 202를 답합니다. 화면이 2초마다 `GET /me/body/photos/queue`로 앞에 몇 명이 있는지 확인합니다. 줄에는 20명까지 서고, 2분 동안 확인하지 않으면 빠집니다. 재다가 생긴 오류는 `failed`의 `error`로 옵니다. 화면에 붙이는 순서와 로그에 남기는 것은 [`specs/body-photo-queue.md`](specs/body-photo-queue.md)에 있습니다.

| 상태 | code | 언제 |
|---|---|---|
| 400 | `BAD_REQUEST` | `front`나 `side`가 비었거나 빠짐 |
| 400, 413, 422 | 체형 서버가 준 code | 11번의 오류. 체형 서버의 상태와 `code`, `message`, `details`를 그대로 답함 |
| 409 | `BODY_REQUIRED` | 저장된 체형이 없음. "키와 몸무게를 먼저 저장해 주세요." |
| 409 | `BODY_PROFILE_CHANGED` | 재는 동안 키, 몸무게, 나이, 성별이 바뀌어 저장하지 않음 |
| 413 | `PAYLOAD_TOO_LARGE` | 본문이 5MB를 넘음 |
| 422 | `PHOTO_NOT_RELIABLE` | 사진으로 치수를 재기 어려움. `details`는 `{ view: null }` |
| 409 | `PHOTO_IN_QUEUE` | 먼저 보낸 사진이 아직 줄에 있음. 두 주소 모두 |
| 429 | `TOO_MANY_REQUESTS` | 줄이 가득 참. `POST /me/body/photos`는 3명, `queue`는 20명이나 사진의 합 4,000만 자 |
| 503 | `BODY_SERVER_UNAVAILABLE` | 체형 서버에 닿지 못하거나 답의 모양이 틀림 |

```ts
type Me = {
  id: string;
  name: string;
  role: "member" | "operator";
  shop: { id: string; name: string; status: ShopStatus } | null; // 입점 신청을 안 했으면 null
  taste: "neat" | "easy" | "bold" | null;
  personalized: boolean;
  bodyProfile: BodyProfile | null;
};

type Body = {
  heightCm: number;
  shoulderCm: number;
  chestGirthCm: number;
  waistGirthCm: number;
  hipGirthCm: number;
  inseamCm: number;
};
type BodyPart = Exclude<keyof Body, "heightCm">;
type BodyProfileInput = {
  info: { sex: "female" | "male"; heightCm: number; weightKg: number; age: number };
  body: Body;
  measuredParts: BodyPart[]; // 직접 잰 부위
  preference: "snug" | "relaxed" | "oversized";
};
type Outline = { levels: number[]; frontWidthCm: number[]; sideDepthCm: number[] }; // 20개씩. levels는 어깨 관절이 0, 골반 관절이 1인 비율
// 앞모습에서 뼈에 수직으로 잰 너비(cm). 좌우 평균이고 옷 두께가 들어 있음. 몸통, 반대쪽 다리, 손에 붙어 재지 못한 부위는 null
type LimbWidths = {
  upperArmCm: number | null; // 위팔. 어깨에서 팔꿈치로 60% 내려온 곳
  forearmCm: number | null;  // 아래팔. 팔꿈치에서 손목으로 30% 내려온 곳
  wristCm: number | null;    // 손목 바로 위
  thighCm: number | null;    // 허벅지 가운데. 가장 굵은 곳이 아님
  calfCm: number | null;     // 종아리. 무릎에서 발목으로 30% 내려온 곳
};
type BodyProfile = BodyProfileInput & {
  photoParts: BodyPart[]; // body의 값이 사진으로 잰 값인 부위. measuredParts에도 여기에도 없으면 짐작한 값. 지금은 네 부위와 inseamCm만 들어감
  photoOnly: {
    armLengthCm: number | null; // 어깨 끝에서 손목까지. 재지 못했으면 null
    thighGirthCm: number | null; // 지금은 늘 null
    outline: Outline | null;    // 사진으로 구한 윤곽. 없으면 null
    limbWidths: LimbWidths | null; // 사진으로 구한 팔다리 너비. 없으면 null
  };
  updatedAt: string;
};
type PhotoQueue =
  | { status: "none" }                                        // 줄에 없음. 서버를 다시 켜도 줄이 사라짐
  | { status: "waiting"; ahead: number; secondsLeft: number } // 앞에 있는 사람 수(재고 있는 사람도 셈)와 결과까지 남은 시간의 어림
  | { status: "measuring"; ahead: 0; secondsLeft: number }
  | { status: "done" }                                        // 저장함. GET /me로 새 치수를 받음
  | { status: "failed"; error: ApiError };                    // done과 failed는 10분 동안 나옴

type Settings = {
  payWay: PayWay;
  receiver: Receiver | null; // 저장해 둔 배송지
  shareMannequin: boolean;   // 친구에게 내 마네킹 보여 주기
  alertTime: "noon" | "evening" | "both";
  alertKinds: GarmentKind[];         // 새 옷 알림을 켠 종류
  declinedAlertKinds: GarmentKind[]; // "다음에"를 누른 종류. 다시 묻지 않음
};
```

### 껄룩이가 기억하는 취향

손님이 "기억해 줘"를 누를 때만 저장합니다. 로그인이 필요합니다.

```
GET    /me/memories        Page<Memory>
POST   /me/memories        MemoryInput    Memory (201)
DELETE /me/memories/:id    204
```

```ts
type MemoryInput = {
  text: string;     // 손님에게 보여 주는 말. "치마는 안 입어요". 100자까지
  likes: boolean;   // 좋아하면 true, 피하면 false
  conditions: { kinds?: GarmentKind[]; types?: string[]; colors?: ColorFamily[]; maxPrice?: number }; // 추천 계산에 씀. 조건으로 못 바꾸는 말이면 {}
};
type Memory = MemoryInput & { id: string; createdAt: string };
```

- 취향은 나누지 않고 나중에 저장한 것부터 한 번에 다 줍니다. `nextCursor`는 늘 `null`입니다.
- `text`가 같으면 새로 만들지 않고 `likes`, `conditions`, `createdAt`을 지금 저장한 것으로 고칩니다. 껄룩이는 나중에 한 말을 따릅니다.
- 한 손님이 50개까지 저장합니다. 넘으면 409 `TOO_MANY_MEMORIES`입니다.
- `conditions`의 `kinds`, `types`, `colors`는 각각 20개까지, `types`의 낱말은 20자까지입니다. 넘으면 400입니다.
- `maxPrice`는 원 단위이고, 이 값 아래를 좋아한다는 뜻이라 `likes`는 늘 `true`입니다. "바지는 5만 원 아래"면 `kinds`와 함께 옵니다.
- `types`에는 껄룩이 서버가 쓰는 낱말(`니트`, `코트`)이 들어갑니다. 껄룩이만 읽으므로 쇼핑몰 서버는 뜻을 보지 않고 저장합니다.
- 껄룩이가 보내는 `text`는 손님의 말이 아니라 정해진 문장입니다. 손님의 말에는 몸이나 사정 이야기가 섞일 수 있습니다.

### 찜과 알림

모두 로그인이 필요합니다. `PUT`과 `DELETE`는 두 번 보내도 결과가 같습니다. 찜 목록은 나중에 찜한 옷부터이고, 그만 파는 옷은 빠집니다.

```
GET    /me/wishes                    Page<Product>
PUT    /me/wishes/:productId         204
DELETE /me/wishes/:productId         204
PUT    /me/brands/:brandName         브랜드 찜 (204)
DELETE /me/brands/:brandName         204
GET    /me/alerts                    Page<Alert>
PUT    /me/alerts/:id/read           204
GET    /me/restocks                  Page<Restock>   재입고를 기다리는 옷
POST   /me/restocks                  { productId, size, colorName }  Restock (201)
DELETE /me/restocks/:id              204
```

```ts
type Alert = {
  id: string;
  kind: "matches" | "newFit" | "priceDown" | "restock"; // 가진 옷과 어울림, 맞는 새 옷, 할인, 재입고
  title: string;
  product: Product;
  createdAt: string;
  readAt: string | null;
};
type Restock = { id: string; product: Product; size: Size; colorName: string };
```

## 3. 상품

로그인하지 않아도 볼 수 있습니다.

```
* GET  /products                   Page<Product>
* GET  /products/:id               ProductDetail
* GET  /products/suggestions?q=    { brands: string[], names: string[] }
* GET  /searches/popular          Page<string>   최근 7일 동안 많이 찾은 말. 10개까지
* POST /searches                  { q }   찾은 말 세기 (204)
* GET  /lag                       { avg, last }   3D 피팅룸의 지연 기록
* POST /lag                       { run, mode, version, top, pants, rows }  지연 기록 남기기 (204)
* GET  /products/recent            { seen: Product[], alike: Product[] }
* POST /products/:id/views         본 기록 (204)
* POST /products/:id/tries         { size, colorName, hemCutCm }  입어 본 기록 (204)
  GET  /products/:id/model         ?size=&colorName=   ProductModel   비슷한 체형에 입힌 3D. 12번
* GET  /products/:id/reviews       Page<Review>       최근 후기부터. 로그인하지 않아도 봄
  GET  /products/:id/questions     Page<Question>     판매자가 답한 것만
  GET  /products/changes           Page<ProductChange>  ?since=  바뀐 옷. 껄룩이 서버가 씀. 10번
  POST /products/by-photo          { imageUrl, slot }  Page<Product>  사진과 비슷한 옷
* GET  /brands                     Page<Brand>
  GET  /brands/:name               Brand
```

- 없는 상품이면 404 `PRODUCT_NOT_FOUND`, 없는 브랜드면 404 `BRAND_NOT_FOUND`
- `seen`은 최근 본 옷 8벌까지입니다. 그만 파는 옷은 빠집니다. 로그인하지 않았으면 빈 배열입니다.
- `alike`는 손님이 본 옷, 입어 본 옷, 담은 옷, 산 옷과 닮은 옷이고, 많이 닮은 것부터 24벌까지입니다. 최근 행동일수록, 보기보다 입어 보기와 담기를 크게 셉니다. `seen`에 있는 옷과 담거나 산 옷, 품절인 옷은 빠집니다. 몸에 맞는지는 서버가 아직 보지 않으니 화면이 안 맞는 옷을 빼고 보여 줍니다.
- `GET /products/suggestions`는 검색창에 적는 동안 보여 줄 말입니다. 파는 옷이 있는 브랜드 2개까지와 옷 이름을 더해 6개까지 줍니다. 띄어쓰기와 대소문자를 가리지 않고, 뜻이 같은 말(코트와 coat)이 든 이름도 줍니다. 적은 말로 시작하는 이름, 적은 말이 든 이름, 뜻이 같은 말이 든 이름 순서이고, 같으면 인기순입니다. 찾은 것이 없으면 마지막 한글을 아직 다 적지 않은 것으로 보고 이어질 수 있는 이름을 줍니다("슬래"로 슬랙스). 낱말이 여럿이면 이름에서 떨어져 있어도 됩니다("싱글 ㅋ"으로 싱글 롱 코트). 이름을 그대로 `q`에 넣으면 그 옷이 나옵니다. `q`가 없거나 `GET /products`의 한도를 넘으면 400입니다.
- 로그인하지 않았거나, `personalized`가 꺼져 있거나, 기록이 없으면 `alike`는 빈 배열입니다.
- `views`와 `tries`는 로그인하지 않은 손님이 보내도 204이고 기록하지 않습니다. `tries`의 사이즈나 색이 그 상품에 없거나 바지가 아닌 옷에 `hemCutCm`을 0보다 크게 보내면 400입니다.
- 화면은 체형을 넣은 손님이 사이즈를 고를 때, 사이즈를 고른 뒤 색을 바꿀 때, 가상 피팅룸으로 갈 때 `tries`를 보냅니다. 부를 때마다 한 줄씩 남으므로 같은 옷의 사이즈를 여러 번 누르면 판매자가 보는 입어 본 기록 수도 그만큼 늘어납니다. 손님 몸에 옷을 입히는 프로그램도 이 기록을 읽습니다([12번](#사이즈를-고르면-손님-몸에-입히기)).
- 입어 본 기록은 판매자의 "입어 본 기록" 화면에 씁니다. 판매자에게는 합친 수만 주고 손님의 치수는 주지 않습니다.
- 손님이 옷을 보고, 입어 보고, 담고, 사고, 반품할 때마다 서버가 한 줄씩 남깁니다(`view`, `try`, `cart`, `buy`, `return`). 화면이 따로 보내는 것은 위의 `views`와 `tries`뿐이고, 나머지는 장바구니, 주문, 반품 주소에서 서버가 남깁니다. 지금은 `return`만 아직 남기지 않습니다.
- 이 기록은 로그인한 손님만 남깁니다. `personalized`가 `false`면 추천에 쓰지 않습니다. 취소한 주문의 `buy`도 추천에 세지 않습니다.
- `POST /searches`는 손님이 검색창에 직접 적어서 찾은 말만 보냅니다. 누가 찾았는지는 받지도 적지도 않습니다. 화면은 한 브라우저에서 같은 말을 하루에 한 번만 보내고, 서버는 이것을 확인하지 못합니다.
- `POST /searches`는 찾은 옷이 없는 말과 한 글자도 204이고 적지 않습니다. 한 글자 조각이 있는 말(`롱 코트`)은 옷에 그대로 적혀 있을 때만 적습니다. 대소문자와 띄어쓰기 수만 다른 말은 같은 말로 셉니다. `q`의 한도는 `GET /products`의 `q`와 같습니다.
- `GET /searches/popular`는 두 번 이상 찾은 말만 많이 찾은 순서로 줍니다. 화면은 다섯 개가 안 되면 순위를 보여 주지 않습니다.
- `POST /lag`는 3D 피팅룸이 잰 숫자만 받습니다. 영상, 몸 치수, 누가 쟀는지는 받지 않습니다. 화면은 주소에 `lag`를 붙였을 때만 보냅니다. `mode`는 `avatar`(아바타 혼자), `webcam`, `compare`(사이즈 비교 화면) 중 하나이고, `rows`는 동작마다 한 줄씩 30줄까지입니다. 재지 못한 값은 `null`이고, -100만부터 100만까지만 받습니다. 같은 `run`의 같은 동작은 다시 보내도 한 번만 남습니다. 재는 값의 이름은 `api/src/lag/lag.controller.ts`에 있습니다.
- `GET /lag`의 `avg`는 방식, 버전, 동작마다 잰 횟수(`n`)와 평균이고, `last`는 방식마다 마지막에 잰 것입니다. 화면의 지연 측정 창만 써서 목록 모양(`Page`)이 아닙니다.
- 브랜드 이름은 겹치지 않습니다. 그래서 주소에 이름을 씁니다.
- 판매 중인 옷만 줍니다. 확인 중인 옷의 번호로 상세를 부르면 404입니다. `GET /products/changes`만 그만 파는 옷의 번호를 `product: null`과 함께 알려 줍니다.
- `createdAt`은 판매를 시작한 때입니다. `soldCount`는 취소한 주문을 세지 않습니다.
- `cursor`는 받을 때와 같은 `sort`로 보내야 합니다. 다르면 400입니다.
- `sort=popular`는 팔린 수가 많은 옷이 먼저 나옵니다. 팔린 수가 같은 옷은 올린 때와 상관없이 섞어서, 신상품과 같은 순서로 나오지 않게 합니다. 섞은 순서는 늘 같습니다.
- `fit`, `similarTo`, `boughtWith`, `sort=fitting`은 서버에 아직 없어서 400입니다. `fit`은 서버가 만들 때까지 화면이 조건에 맞는 옷을 모두 받아 고릅니다(`web/src/api/client.ts`).

`GET /products` 조건입니다. 전부 생략할 수 있습니다.

```
q                    검색어. 100자, 낱말 10개까지. 낱말마다 뜻이 같은 말도 찾음(코트와 coat, 검정과 블랙). 붙여 쓴 "검정바지"는 "검정 바지"로도 찾음. 브랜드와 옷 이름은 띄어쓰기를 가리지 않음("일자슬랙스"). 표는 api/src/products/search-words.ts
kind                 top, outer, pants, skirt, dress
gender               female, male, unisex. female과 male에는 unisex와 성별을 모르는 옷(null)도 나옴
brand                브랜드 이름. 여러 개면 brand=가&brand=나
color                ColorFamily. 여러 개면 하나라도 있는 옷
minPrice, maxPrice   salePrice 기준
onSale               true면 할인하는 옷만
fit                  only = 내 몸에 맞는 옷만, first = 맞는 옷 먼저
sort                 popular(기본), fitting, sold, review, star, new, cheap, expensive, sale
similarTo            이 상품과 비슷한 옷
boughtWith           또래가 이 상품과 같이 많이 산 옷
limit, cursor
```

```ts
type GarmentKind = "top" | "outer" | "pants" | "skirt" | "dress";
type Slot = "top" | "bottom" | "outer";
type ColorFamily = "black" | "gray" | "white" | "beige" | "brown" | "red" | "pink" | "khaki" | "blue" | "navy" | "yellow" | "green" | "purple";

// 판매자가 쓴 이름 그대로. "M", "30", "95", "FREE"
type Size = string;

// Flat은 옷을 펴 놓고 잰 단면. 몸 둘레와 비교할 때는 2를 곱한다.
// 모르는 치수는 null. 추정한 치수의 이름은 estimated에 적는다.
type Cm = number | null;
type Upper = { shoulderCm: Cm; chestFlatCm: Cm; sleeveCm: Cm; lengthCm: Cm };
type Garment = { size: Size; estimated: string[] } & (
  | ({ kind: "top" | "outer" } & Upper)
  | ({ kind: "dress"; hemFlatCm: Cm } & Upper)
  | { kind: "skirt"; waistFlatCm: Cm; hipFlatCm: Cm; hemFlatCm: Cm; lengthCm: Cm }
  | {
      kind: "pants";
      waistFlatCm: Cm; hipFlatCm: Cm; thighFlatCm: Cm; hemFlatCm: Cm;
      frontRiseCm: Cm; backRiseCm: Cm; // 앞밑위, 뒷밑위
      inseamCm: Cm;                    // 안쪽 기장
      lengthCm: Cm;                    // 총장
    }
);

type ProductColor = { name: string; hex: string }; // 한 상품 안에서 색 이름은 겹치지 않음
type GarmentGender = "female" | "male" | "unisex"; // 누가 입는 옷인지
type Product = {
  id: string;
  brand: string;
  name: string;
  kind: GarmentKind;
  gender: GarmentGender | null; // 모르면 null
  price: number;       // 할인 전 가격
  salePrice: number;   // 지금 파는 값. 할인이 없으면 price와 같음
  salePercent: number; // 보여 주기용 정수. 할인이 없으면 0
  fabric: string;
  note: string;        // 한 줄 소개
  colors: ProductColor[];
  sizes: Garment[];    // 작은 사이즈부터
  imageUrls: string[]; // 첫 번째가 대표 사진
  wornUrl: string | null; // 모델이 입은 사진. imageUrls에도 들어 있음. 없으면 null
  detail: "plain" | "knit" | "shirt" | "jacket" | "coat" | "crease" | "pleats" | "denim"; // 그림 마네킹의 옷 무늬
  createdAt: string;
  soldCount: number;
  reviewCount: number;
  starAverage: number | null;     // 후기가 없으면 null
  reserveShipDate: string | null; // 예약 판매면 보내는 날
};

type Stock = { size: Size; colorName: string; left: number | null }; // 0은 품절, null은 재고를 모름
type ProductDetail = {
  product: Product;
  stock: Stock[];
  viewerCount: number | null; // 지금 보는 사람. 서버가 세기 전까지 null
  similarBodies: { total: number; size: Size; count: number } | null; // 비슷한 몸 total명 중 count명이 size를 삼
};

type Brand = {
  id: string;
  name: string;
  intro: string;
  bannerUrl: string | null;
  moods: string[];
  followerCount: number;
  following: boolean;
  record: {
    sizeMatchPercent: number; sizeReturnPercent: number; monthlyFittings: number;
    rebuyPercent: number; nextDayPercent: number; answerHours: number;
  } | null; // 최근 석 달 거래로 센 값. 거래가 없으면 null
  openedAt: string;
};
```

가격은 `salePrice`를 씁니다. `salePercent`로 다시 계산하지 않습니다. 99,000원에서 69,000원이 된 옷은 30%로 계산하면 69,300원이 되기 때문입니다.

## 4. 장바구니와 주문

```
* GET    /cart                                              Page<CartItem>
* POST   /cart/items       { productId, size, colorName, hemCutCm }   Page<CartItem> (201)
* PATCH  /cart/items/:id   { quantity?, checked?, hemCutCm? }         Page<CartItem>
* DELETE /cart/items/:id                                    Page<CartItem>
* POST   /orders/quote     { couponId, repairShopId }       Quote
* POST   /orders           OrderRequest                     Order (201)
  GET    /orders                                            Page<Order>   내 주문, 최근 것부터
* GET    /orders/:id                                        Order
  POST   /orders/:id/cancel                                 Order
* POST   /shipments/:id/received                            Order   "잘 받았어요"
  GET    /repair-shops                                      Page<RepairShop>
  GET    /repair-shops/:id/reviews                          Page<RepairReview>   최근 것부터. 로그인하지 않아도 봄
  POST   /repair-reviews   { orderId, stars, text }         RepairReview (201)
  GET    /me/coupons                                        Page<Coupon>
  POST   /me/coupons/:id/claim                              Coupon  브랜드 쿠폰 받기
```

로그인하지 않아도 장바구니에 담고 고칠 수 있습니다. 주문은 로그인해야 합니다. `/orders`, `/shipments`, `/repair-reviews`, `/me/coupons`는 로그인하지 않았으면 401 `UNAUTHENTICATED`입니다.

주문은 전체를 한 번에 취소합니다. 두 브랜드를 함께 샀으면 한 곳이라도 준비를 시작한 뒤에는 취소할 수 없습니다.

장바구니는 나누지 않고 한 번에 다 줍니다. `nextCursor`는 늘 `null`입니다.

- 로그인하지 않은 손님은 서버가 `guest` 쿠키로 기억합니다. 처음 담을 때 쿠키를 주고, 마지막으로 담은 때부터 30일 동안 둡니다. 품절이나 없는 상품이라 담지 못하면 쿠키를 주지 않습니다.
- 가입하거나 로그인하면 담아 둔 옷을 회원의 장바구니에 합치고 쿠키를 지웁니다. 같은 줄이 있으면 수량을 더하고, 한쪽이라도 체크되어 있으면 체크합니다. 화면은 로그인한 뒤 `GET /cart`를 다시 부릅니다.
- 담을 때 품절이면 409 `OUT_OF_STOCK`. 그 상품에 없는 사이즈나 색이면 400
- `quantity`는 1부터 99까지, `hemCutCm`은 0부터 6까지의 정수입니다. 밑단은 바지만 줄일 수 있습니다.
- 수선 길이를 고쳐서 다른 줄과 같아지면 한 줄로 합칩니다.
- 담아 둔 뒤에 그만 파는 옷은 `left`가 0입니다.
- 같은 상품, 사이즈, 색, 수선 길이를 또 담으면 줄을 늘리지 않고 `quantity`를 1 올립니다. 체크를 풀어 둔 줄이면 다시 체크합니다.
- 금액은 서버가 계산합니다. 화면은 받은 값을 보여 주기만 합니다.

`POST /orders`에는 `Idempotency-Key` 헤더를 붙입니다. 같은 키가 또 오면 새로 만들지 않고 처음 주문을 돌려줍니다. 거절된 키는 저장하지 않습니다.

- 헤더가 없으면 400입니다. 밑단을 줄일 옷이 있는데 수선집을 고르지 않아도 400입니다.
- 취소하면 재고와 쿠폰이 돌아옵니다. 이미 취소한 주문을 또 취소하면 그 주문을 그대로 돌려줍니다.
- `coupons`에는 쓸 수 있는 것과 조건이 안 맞는 것만 있고, 이미 쓴 쿠폰은 없습니다.

| 상태 | code | 언제 |
|---|---|---|
| 400 | `EMPTY_CART` | 체크한 옷이 없음 |
| 404 | `ORDER_NOT_FOUND` | 없는 주문이거나 남의 주문 |
| 409 | `OUT_OF_STOCK` | `details`에 `{ itemIds: string[] }` |
| 409 | `PRICE_CHANGED` | `expectedTotal`이 서버 계산과 다름 |
| 409 | `ALREADY_PREPARING` | 판매자 한 곳이라도 준비를 시작해서 취소할 수 없음 |
| 404 | `SHIPMENT_NOT_FOUND` | 받았다고 한 배송이 없거나 남의 배송 |
| 409 | `NOT_SHIPPED` | 판매자가 보내기 전에 받았다고 함 |

```ts
type NewCartItem = { productId: string; size: Size; colorName: string; hemCutCm: number }; // 안 줄이면 0
type CartItem = {
  id: string;
  product: Product;
  size: Size;
  colorName: string;
  hemCutCm: number;
  quantity: number;
  checked: boolean; // 이번에 주문할 옷인지
  left: number | null;
};

type RepairShop = { id: string; name: string; starAverage: number | null; reviewCount: number; days: number; extra: number }; // extra는 더 내는 돈. 후기가 없으면 starAverage는 null
type RepairReview = { id: string; name: string; stars: number; text: string; mine: boolean; createdAt: string }; // name은 첫 글자만 남김("민**")
type Coupon = {
  id: string;
  name: string;
  brand: string | null; // 이 브랜드의 옷에만 쓰는 쿠폰. null이면 떼껄룩 쿠폰
  minus: number;
  over: number;    // 이 금액부터 쓸 수 있음. brand가 있으면 그 브랜드 옷값만 셈
  usable: boolean; // 지금 주문에 쓸 수 있는지. GET /me/coupons에서는 state가 available이면 true
  state: "claimable" | "available" | "used";
};
type QuoteRequest = { couponId: string | null; repairShopId: string | null }; // 수선할 옷이 없으면 null
type Quote = {
  items: CartItem[]; // checked인 옷만
  goods: number; hems: number; discount: number; shipping: number;
  total: number;     // goods + hems + shipping - discount
  coupons: Coupon[];
};

type PayWay = "card" | "bank" | "easy";
type Receiver = { name: string; phone: string; address: string; addressDetail: string; memo: string };
type OrderRequest = QuoteRequest & { receiver: Receiver; payWay: PayWay; expectedTotal: number }; // 손님이 화면에서 본 금액

type OrderItem = {
  id: string;
  productId: string;
  name: string;  // name, color, price는 주문한 때의 값
  color: ProductColor;
  size: Size;
  hemCutCm: number;
  quantity: number;
  price: number; // 한 벌 값
  product: Product;
  reviewed: boolean;
};
type Shipment = {
  id: string;
  brand: string;
  itemIds: string[];
  status: "paid" | "preparing" | "shipped" | "delivered";
  carrier: string | null;
  trackingNumber: string | null;
  canceledAt: string | null;   // 판매자가 보내지 못해 이 배송만 취소한 때. 손님이 주문을 취소한 때는 Order의 canceledAt
  cancelReason: string | null; // 판매자가 손님에게 적은 까닭
};
type Order = {
  id: string;          // UUID. 주소와 요청에는 이것을 씀
  orderNumber: string; // 사람이 보는 짧은 주문번호. "20261225-0013"
  orderedAt: string;
  canceledAt: string | null;
  items: OrderItem[];
  shipments: Shipment[];
  receiver: Receiver | null;
  goods: number; hems: number; discount: number; shipping: number; total: number;
  payWay: PayWay;
  repairShop: { id: string; name: string; canReview: boolean } | null; // 밑단을 줄이지 않은 주문이면 null
};
```

`orderNumber`는 주문한 날(한국 시간)과 네 자리 이상의 숫자이고 DB가 만듭니다. 뒤 숫자는 날이 바뀌어도 이어서 늘어나므로 그날 몇 번째 주문인지를 뜻하지 않습니다. 짐작하기 쉬운 번호라서 이 번호로 주문을 찾는 주소는 만들지 않습니다.

택배사와 아직 잇지 않아서, 손님이 "잘 받았어요"를 눌러야 `delivered`가 됩니다. 이미 받은 배송에 다시 눌러도 답은 같습니다.

수선집 후기는 밑단을 줄인 주문 하나에 한 번만 씁니다. 수선한 옷이 든 배송을 모두 받았고 아직 쓰지 않았으면 `repairShop.canReview`가 `true`입니다. 판매자가 취소한 배송은 기다리지 않습니다.
- `stars`는 1부터 5까지의 정수, `text`는 1자부터 300자까지입니다. 어느 수선집인지는 서버가 주문에서 읽습니다.
- 내 주문이 아니면 404 `ORDER_NOT_FOUND`, 수선하지 않은 주문이면 409 `NO_REPAIR`, 받기 전이면 409 `NOT_DELIVERED`, 두 번째는 409 `ALREADY_REVIEWED`, 없는 수선집의 후기를 보면 404 `REPAIR_SHOP_NOT_FOUND`

배송 상태는 주문이 아니라 `Shipment`에 있습니다. 한 번에 두 브랜드의 옷을 사면 두 판매자가 따로 보내기 때문입니다.

결제를 토스페이먼츠로 붙이면 주문이 두 단계가 됩니다. `POST /orders`가 결제 전 주문을 만들고, 손님이 결제창을 마친 뒤 서버가 토스에 승인을 요청합니다. 결제 방식을 정하면 이 부분을 고칩니다.

## 5. 반품, 후기, 질문

로그인이 필요합니다.

```
GET    /returns                                                     Page<ReturnRequest>
POST   /returns                { orderItemId, quantity, reason, misfit, triedFit }    ReturnRequest (201)
PATCH  /returns/:id            { answer }   판매자의 질문에 답하기       ReturnRequest
DELETE /returns/:id            신청 취소 (204)
POST   /returns/:id/dispute    { dispute }  거절당한 반품을 운영자에게 부탁하기   ReturnRequest

* GET    /me/reviews             Page<Review>
* POST   /reviews                { orderItemId, stars, fit, text, showHeight }    Review (201)
* DELETE /reviews/:id            204
POST   /reviews/:id/report     204

GET    /me/questions           Page<Question>
POST   /questions              { productId, topic, title, question }  Question (201)
```

- 교환은 만들지 않습니다. 반품하고 다시 주문합니다(2026-12-26 소망).
- 판매자가 옷을 보낸 뒤(`shipped`, `delivered`)에 신청합니다. 보내기 전이거나, 취소한 주문이거나, 수선한 옷이면 409 `NOT_RETURNABLE`. 준비를 시작하기 전에는 주문을 취소합니다.
- 산 옷이 아니면 404 `ORDER_ITEM_NOT_FOUND`, 없는 신청이면 404 `RETURN_NOT_FOUND`, 판매자가 묻지 않았는데 답하면 409 `NOT_ASKED`
- `misfit`은 `reason`이 `misfit`일 때만, `triedFit`은 `misfit`이 있을 때만 보냅니다.
- 이미 신청한 수와 더해서 산 수를 넘으면 409 `ALREADY_REQUESTED`, 판매자가 받기로 한 뒤에 취소하면 409 `ALREADY_ACCEPTED`, 거절한 뒤에 취소하면 409 `ALREADY_REFUSED`
- 판매자가 이유를 적어 거절하면(`refused`) 손님은 운영자에게 한 번 부탁할 수 있습니다(`disputed`). 거절한 반품이 아니거나 운영자가 이미 정했으면 409 `NOT_REFUSED`(2026-12-26 소망)
- 후기는 받은 옷(`delivered`)에만 쓰고, 산 옷 하나에 한 번만 씁니다. 받기 전이면 409 `NOT_DELIVERED`, 두 번째는 409 `ALREADY_REVIEWED`, 산 옷이 아니면 404 `ORDER_ITEM_NOT_FOUND`
- 판매자가 자기 가게의 옷에 쓰면 409 `OWN_PRODUCT`(2026-12-28 소망)
- `text`는 1자부터 300자까지입니다. 후기는 고치지 않고 지운 뒤 다시 씁니다. 내 후기가 아니면 404 `REVIEW_NOT_FOUND`
- 후기는 누구나 보므로 `name`은 첫 글자만 남기고(`민**`, 별은 늘 두 개), `heightCm`은 `showHeight`가 `true`일 때만 쓴 때의 키를 남깁니다. 아니면 `null`입니다.
- 나와 키가 비슷한 사람의 후기는 화면이 받은 후기에서 고릅니다. 후기 신고(`/reviews/:id/report`)와 판매자의 답글은 서버에 아직 없습니다.
- 같은 상품에 같은 `topic`으로 물으면 새 질문을 만들지 않고 묶어서 셉니다. 한 손님은 한 번만 셉니다.

```ts
type ReturnRequest = {
  id: string;
  item: OrderItem;
  quantity: number;        // 반품하는 벌 수. 산 수보다 적을 수 있음
  buyerName: string;
  reason: "misfit" | "changed" | "defect" | "wrong"; // 사이즈가 안 맞음, 마음이 바뀜, 불량, 다른 옷이 옴
  misfit: string | null;   // 안 맞은 곳("허리", "길이"). 고르지 않았거나 다른 까닭이면 null
  triedFit: string | null; // 입어 봤을 때 그곳의 결과("4cm 김")
  status: "asked" | "question" | "accepted" | "refused" | "disputed";
  question: string | null;
  answer: string | null;
  refusal: string | null;   // 판매자가 적은 거절한 이유
  dispute: string | null;   // 손님이 운영자에게 부탁하며 적은 말
  settledAt: string | null; // 운영자가 정한 시각. 있으면 아무도 바꾸지 못함
  createdAt: string;
};

type Review = {
  id: string;
  product: { id: string; name: string };
  name: string;
  heightCm: number | null; // 보여 주지 않기로 했거나 체형을 안 넣은 손님이면 null
  size: Size;
  stars: number;           // 1에서 5
  fit: "small" | "right" | "large";
  text: string;
  answer: string | null;   // 판매자 답글
  mine: boolean;
  createdAt: string;
};

type Question = {
  id: string;
  product: { id: string; name: string };
  topic: string;     // 묶는 기준("wash")
  title: string;     // "세탁은 어떻게 하나요?"
  phrases: string[]; // 손님이 쓴 말. 최근 4개
  count: number;     // 물어본 손님 수
  mine: boolean;
  answer: string | null;
};
```

## 6. 옷장과 수선

로그인이 필요합니다.

```
GET    /closet            Page<ClosetItem>
POST   /closet            { productId, size, colorName } 또는 { name, imageUrl }   ClosetItem (201)
POST   /closet/match      { imageUrl }   { product: Product | null }   사진이 우리 상품인지 찾기
GET    /looks             Page<Look>
POST   /looks             { name, outfit: OutfitInput }   Look (201)

GET    /repairs           Page<Repair>
GET    /repairs/options   RepairOptions
POST   /repairs           RepairRequest   Repair (201)
```

주문하면 서버가 옷장에 옷을 넣고, 주문을 취소하면 뺍니다. 금액은 서버가 `RepairOptions`로 다시 계산합니다. `expectedTotal`과 다르면 409 `PRICE_CHANGED`입니다. `POST /repairs`에도 `Idempotency-Key`를 붙입니다.

```ts
type OutfitInput = { [slot in Slot]?: NewCartItem };
type Outfit = { [slot in Slot]?: NewCartItem & { product: Product } };
type ClosetItem =
  | { id: string; kind: "product"; product: Product; size: Size; colorName: string; hemCutCm: number; orderItemId: string | null }
  | { id: string; kind: "photo"; name: string; imageUrl: string };
type Look = { id: string; name: string; outfit: Outfit };

type PriceOption = { id: string; name: string; price: number };
type RepairOptions = {
  fix: { upper: PriceOption[]; bottom: PriceOption[] };
  make: { basePrice: number; fabrics: PriceOption[]; colors: ProductColor[] };
};
type RepairRequest = { repairShopId: string; expectedTotal: number } & (
  | { kind: "fix"; closetItemId: string; workIds: string[] }
  | { kind: "make"; fabricId: string; colorName: string; width: "slim" | "straight" | "wide"; lengthCm: number } // 발목이 0, 짧으면 음수
);
type Repair = { id: string; title: string; detail: string; repairShopName: string; price: number; createdAt: string };
```

## 7. 함께 쓰기

### 친구

로그인이 필요합니다.

```
GET  /friends                      Page<Friend>
POST /friends/invites              { url }   초대 링크 만들기 (201)
POST /friends/invites/:token       친구 되기 (204)
POST /friends/:id/share-request    마네킹을 보여 달라고 부탁하기 (204)
```

```ts
type Friend = {
  id: string;
  name: string;
  relation: string;   // "친구", "가족"
  body: Body | null;  // 친구가 보여 주지 않으면 null
  preference: BodyProfileInput["preference"] | null;
  asked: boolean;     // 이미 부탁했는지
};
```

### 룩로그

보는 것은 누구나, 쓰는 것은 로그인한 사람만 합니다.

```
GET    /posts                   Page<Post>   ?short=true, ?nearMe=true, ?wanted=true, ?mine=true, ?productId=
GET    /posts/:id               Post
POST   /posts                   { text, outfit: OutfitInput, isShort, paper, view }   Post (201)
PUT    /posts/:id/want          좋아요 (204)
DELETE /posts/:id/want          204
GET    /posts/:id/comments      Page<Comment>
POST   /posts/:id/comments      { text }   Comment (201)
POST   /posts/:id/report        204
```

체형을 넣지 않은 손님이 글을 쓰면 409 `BODY_REQUIRED`입니다. 마네킹을 그릴 치수가 없기 때문입니다.

```ts
type Post = {
  id: string;
  author: string;
  heightCm: number;
  body: Body;       // 마네킹을 그릴 때 씀
  text: string;
  outfit: Outfit;
  bought: boolean;  // 산 옷이 하나라도 있으면 true
  wants: number;
  wanted: boolean;
  isShort: boolean;
  paper: "magazine" | "polaroid" | "note" | "stamp" | "news";
  view: "mannequin" | "ar";
  mine: boolean;
  createdAt: string;
};
type Comment = { id: string; name: string; text: string; createdAt: string };
```

### 선물

받는 사람은 로그인하지 않아도 됩니다. 링크의 `token`을 아는 사람만 열 수 있습니다.

```
POST /gifts                   { productId, friendId, message, payWay, expectedTotal }   SentGift (201)
GET  /me/gifts                Page<SentGift>
GET  /gifts/:token            ReceivedGift
POST /gifts/:token/accept     { productId, size, colorName, receiver }   ReceivedGift
```

- `POST /gifts`에도 `Idempotency-Key`를 붙입니다. 링크로 보내면 `friendId`는 `null`입니다.
- 받는 사람이 넣은 키와 몸무게는 서버로 보내지 않습니다. 화면이 `choices`에서 맞는 옷을 고릅니다.
- 이미 받은 선물이면 409 `ALREADY_ACCEPTED`

```ts
type SentGift = { id: string; url: string; toName: string | null; message: string; product: Product; receivedProduct: Product | null; createdAt: string };
type ReceivedGift = {
  fromName: string;
  toName: string | null;
  message: string;
  product: Product;
  choices: Product[]; // 대신 고를 수 있는 옷. 같은 종류이고 값이 같거나 싼 옷
  accepted: { product: Product; size: Size; colorName: string } | null;
};
```

## 8. 판매자

로그인이 필요합니다. 입점 신청 말고는 가게가 승인되어야 하고, 아니면 403 `SHOP_NOT_APPROVED`입니다. 판매자는 자기 가게의 값만 봅니다.

### 가게

```
* GET   /seller/shop            Shop         신청한 적이 없으면 404 SHOP_NOT_FOUND
* POST  /seller/shop            ShopInput    입점 신청. Shop (201), 이름이 겹치면 409 SHOP_NAME_TAKEN
* PUT   /seller/shop            ShopInput    서류를 고쳐서 다시 신청. Shop
PATCH /seller/shop/page       { intro?, bannerUrl? }   브랜드 페이지 꾸미기. Shop
GET   /seller/home            SellerHome   첫 화면의 할 일
GET   /seller/payout?month=2026-12         Payout
GET   /seller/partners        Partners
PATCH /seller/partners        { carrierId?, repairShopIds? }   Partners
POST  /seller/partners/storage-request     창고 상담 신청 (204)
```

지금 서버에는 `GET`, `POST`, `PUT /seller/shop`만 있고, `name`만 받아 `{ id, name, status, requestNote, canReapply }`를 답합니다. 사업자 번호, 서류, 계좌, 반품 주소는 암호화와 파일 올리기(13번)를 정한 뒤에 받습니다.
- 이름은 16자까지이고, 띄어쓰기나 대소문자만 다른 이름도 겹친 것으로 봅니다.
- 이미 신청했는데 또 `POST`하면 409 `ALREADY_APPLIED`
- 승인된 가게의 이름은 아직 바꿀 수 없습니다. `PUT`은 409 `ALREADY_APPROVED`
- 거절된 가게(`refused`)는 `PUT`으로 한 번만 다시 신청합니다. 다시 신청할 수 있으면 `canReapply`가 `true`입니다. 다시 신청한 것도 거절되면 409 `SHOP_REFUSED`

아래는 나머지 값도 받게 된 뒤의 약속입니다. 승인된 가게가 서류나 계좌를 고쳐도 `status`는 `approved` 그대로라서 계속 팔 수 있습니다. 고친 값은 `pendingInput`에 두고, 운영자가 확인하면 바뀝니다. 그때까지는 앞의 계좌로 정산합니다.

```ts
type ShopStatus = "review" | "needsInfo" | "approved" | "refused";
type ShopInput = {
  name: string;
  businessNumber: string;
  businessFileUrl: string;
  account: { bank: string; number: string; holder: string };
  returnAddress: string;
};
type Shop = ShopInput & {
  id: string;
  status: ShopStatus;
  pendingInput: ShopInput | null; // 승인된 뒤에 고쳐서 확인을 기다리는 값
  requestNote: string | null; // 운영자가 고쳐 달라고 적은 말이나 거절한 이유
  canReapply: boolean; // 거절됐지만 한 번 다시 신청할 수 있는지
  intro: string;
  bannerUrl: string | null;
};
type SellerHome = {
  toFix: Listing[];
  ordersToSend: number;
  returnsAsked: number;
  questionsOpen: number;
  lowStock: { product: Product; size: Size; colorName: string; left: number }[];
  modelFailed: Listing[];
  drafts: number; // 올리다 만 옷
};
type Payout = {
  shopName: string;
  month: string;     // "2026-12". 한국 시간으로 1일 0시부터 말일까지
  sales: number;
  returned: number;
  held: number;      // 처리 중인 반품이라 다음 달로 미룬 돈
  coupons: number;   // 이 가게가 만든 쿠폰으로 깎아 준 돈. 보낼 돈에서 뺌
  feePercent: number;
  amount: number;    // 보낼 돈
  confirmedAt: string | null;
};
type Partners = {
  carriers: { id: string; name: string; days: string; price: number }[];
  carrierId: string;
  repairShops: (RepairShop & { on: boolean })[];
  storageRequested: boolean;
};
```

### 상품 올리기

```
* GET   /seller/products                 Page<Listing>   ?status=, ?q=
* POST  /seller/products                 { items: ListingInput[] }   Page<Listing> (201)
* POST  /seller/products/check           ListingCheck    올리기 전에 살펴보기. { odd: OddMeasure[], note: string | null }
* PUT   /seller/products/:id             ListingInput    고쳐서 다시 확인받기. Listing
* PATCH /seller/products/:id/stock       { size, colorName, left }   Listing
PUT   /seller/products/sale            { productIds, salePercent }   0이면 할인 끝 (204)
PUT   /seller/products/reserve         { productIds, shipDate }      null이면 예약 끝 (204)

GET    /seller/drafts                  Page<Draft>
PUT    /seller/drafts/:id              Draft에서 id를 뺀 값   Draft
DELETE /seller/drafts/:id              204
POST   /seller/drafts/read             { fileUrls: string[], text: string | null }   Job (202)
POST   /seller/imports                 { address }   SiteImport (201)
POST   /seller/imports/:id/verify      확인 코드 검사 후 읽기 시작. Job (202)
GET    /seller/jobs/:id                Job
```

지금 서버에는 `/seller/products`의 `GET`, `POST`, `POST /check`, `PUT /:id`, `PATCH /:id/stock`이 있습니다.

- 한 벌을 올릴 때도 `items`에 하나만 넣어 보냅니다. 한 번에 50벌까지이고, 한 벌이라도 틀리면 모두 올리지 않습니다.
- `sizes`에는 옷 종류의 치수 칸이 모두 있어야 합니다. 모르는 치수는 `null`로 보냅니다. `stock`에는 사이즈와 색의 조합이 모두 있어야 합니다.
- `imageUrls`는 파일 올리기(13번)가 생길 때까지 빈 목록으로 보냅니다. 고칠 때는 이미 있던 사진의 주소만 남길 수 있습니다.
- 같은 치수를 다른 모든 사이즈와 견줘 20% 넘게 다르면 잘못 적은 값으로 봅니다. `POST /check`의 `odd`에 어느 칸이고 무엇과 다른지 담습니다. 소수점을 빠뜨린 것 같으면(39를 390으로) `suggestedCm`에 고칠 값을 줍니다. 추정한 치수(`estimated`)는 묻지 않습니다. `POST /check`는 아무것도 저장하지 않습니다.
- 이상한 치수를 그대로 올리면 409 `ODD_MEASURES`이고, `details`에 칸마다 한 줄씩 적습니다. 판매자가 맞다고 한 칸을 `confirmed`에 넣어 보내면 다시 묻지 않고 올립니다. `confirmed`는 저장하지 않으므로 `PUT /:id`에도 다시 넣습니다.
- 맞다고 해서 올라온 옷은 `risk`에 이유를, `evidence`에 견준 두 값을 담아 운영자가 먼저 보게 합니다. 이상한 값이 `right`입니다. `model`은 아직 `null`입니다.
- `POST /check`의 `note`는 설명 초안입니다. 없는 내용을 지어내지 않도록 AI를 부르지 않고, 판매자가 넣은 이름, 옷감, 색만 잇습니다. 이름과 옷감이 모두 없으면 `null`입니다. 가격과 치수는 나중에 고치면 틀린 값이 남으므로 적지 않습니다.
- `PUT /:id`로 고치면 팔던 옷도 `review`로 돌아갑니다. 이미 팔린 색이나 사이즈를 빼면 409 `ALREADY_SOLD`입니다. 재고만 고치면 `status`는 그대로입니다.
- `PUT /:id`는 이미 있던 색과 사이즈의 재고를 바꾸지 않습니다. 고치는 사이에 팔린 옷이 되살아나지 않게 하려는 것입니다. 재고는 `PATCH /:id/stock`으로 고칩니다.
- 판매자가 할인율을 정하면 서버가 `salePrice`를 계산합니다(10원 단위 반올림).
- 올리면 상태가 `review`이고, 운영자가 확인하면 `selling`이 됩니다.
- 자료를 읽는 일은 오래 걸리므로 `Job`을 먼저 주고, 화면이 2초마다 `GET /seller/jobs/:id`로 확인합니다. 읽은 옷은 `drafts`에 들어갑니다.
- 사이트에 확인 코드가 없으면 409 `CODE_NOT_FOUND`, 사이트를 못 열면 409 `SITE_UNREACHABLE`
- 판매자가 적은 사이트는 서버가 직접 엽니다. `http`와 `https`만 열고, 내부 주소(`localhost`, 사설 IP)와 그쪽으로 넘기는 리다이렉트는 열지 않습니다. 이때도 409 `SITE_UNREACHABLE`입니다.
- 가격은 AI가 정하지 않습니다. 자료에 없으면 `null`로 둡니다.

```ts
type ListingInput = {
  name: string;
  kind: GarmentKind;
  gender: GarmentGender;
  price: number;
  fabric: string;
  note: string;
  detail: Product["detail"];
  colors: ProductColor[];
  sizes: Garment[];
  stock: { size: Size; colorName: string; left: number }[];
  imageUrls: string[];
  confirmed: string[]; // 이상해 보이지만 판매자가 맞다고 한 칸. "L.waistFlatCm"
};
// 아직 적지 않은 이름과 옷감은 "", 모르는 치수는 null
type ListingCheck = Pick<ListingInput, "name" | "kind" | "fabric" | "colors" | "sizes" | "confirmed">;
type OddMeasure = { size: Size; part: string; label: string; cm: number; nearSize: Size; nearCm: number; suggestedCm: number | null }; // part는 "waistFlatCm"
type Listing = {
  id: string;
  shopName: string;
  product: Product;
  stock: Stock[];
  status: "review" | "fix" | "selling";
  requestNote: string | null; // 운영자가 고쳐 달라고 적은 말
  updatedAt: string; // 옷이나 재고가 마지막으로 바뀐 시각
  risk: string | null; // 운영자가 먼저 봐야 하는 이유
  evidence: { left: Evidence; right: Evidence } | null;
  model: ModelState | null;   // 12번. 3D 서버를 잇기 전이면 null
};
type Evidence = { label: string; value: string; imageUrl: string | null };

// 아직 다 못 채운 옷. 비어 있는 칸은 null
type Draft = { id: string; ask: "size" | "fabric" | "photos" | "price" | null } & { [key in keyof ListingInput]: ListingInput[key] | null };
type Job = { id: string; status: "working" | "done" | "failed"; draftIds: string[]; error: ApiError | null };
type SiteImport = { id: string; address: string; code: string }; // code는 사이트의 <head>에 넣을 한 줄
```

### 주문, 반품, 질문, 후기

```
GET   /seller/shipments                  Page<SellerShipment>   ?tab=new, sent, canceled
POST  /seller/shipments/:id/prepare      준비 시작. SellerShipment
POST  /seller/shipments/:id/send         { carrier, trackingNumber }   보냈다고 알리기. SellerShipment
POST  /seller/shipments/:id/cancel       { reason }   보내지 못하는 우리 가게 옷만 취소하기. SellerShipment
GET   /seller/returns                    Page<ReturnRequest>
PATCH /seller/returns/:id                  { status, question?, refusal? }   ReturnRequest
GET   /seller/questions                    Page<Question>
PUT   /seller/questions/:id/answer         { answer }   Question
GET   /seller/reviews                      Page<Review>   ?tab=open, low, all
PUT   /seller/reviews/:id/answer           { answer }   Review
GET   /seller/products/:id/insights        Insights
GET   /seller/coupons                      Page<Coupon>
POST  /seller/coupons                      { minus }   Coupon (201)
DELETE /seller/coupons/:id                 그만 주기 (204)
```

지금 서버에는 `/seller/shipments`와 `/seller/returns`가 있습니다. 운영자가 멈춘 가게의 주인도 이미 받은 주문과 반품은 처리할 수 있습니다.

- 택배사와 아직 잇지 않아서, 판매자가 택배사와 송장 번호를 직접 적습니다. 준비를 시작하지 않았으면 409 `NOT_PREPARING`입니다. 보낸 뒤에 `send`를 다시 부르면 잘못 적은 번호를 고칩니다.
- 도착했는지는 택배사와 이어야 알 수 있어서, `delivered`로 바꾸는 주소는 아직 없습니다. 반품은 `shipped`부터 신청할 수 있습니다.
- `PATCH /seller/returns/:id`에서 `status`를 `question`으로 보내면 `question`도 같이 보냅니다. 새로 물으면 지난 `answer`는 지웁니다. `refused`로 보내면 `refusal`도 같이 보냅니다. `asked`로 보내면 되돌리기입니다. 운영자가 보고 있거나 정한 반품이면 409 `WITH_OPERATOR`입니다.
- 반품을 받아도 재고는 저절로 늘지 않습니다. 옷이 돌아온 뒤 판매자가 재고를 고칩니다.
- 우리 가게의 주문이나 반품이 아니면 404 `SHIPMENT_NOT_FOUND`, `RETURN_NOT_FOUND`
- 판매자 쿠폰으로 깎아 준 돈은 쿠폰을 만든 판매자가 냅니다. 떼껄룩 쿠폰은 떼껄룩이 냅니다.
- 취소한 주문을 준비하거나 보내거나 다시 취소하면 409 `ORDER_CANCELED`
- 판매자는 보내기 전까지 까닭을 적어 자기 가게의 옷만 취소합니다. 이미 보냈으면 409 `ALREADY_SENT`입니다. 같은 주문의 다른 가게 옷은 그대로 갑니다. 모든 가게가 취소하면 주문도 취소되어 쿠폰을 다시 쓸 수 있습니다. 팔 옷이 없어서 취소하는 일이 많으므로 재고는 돌려놓지 않습니다.
- 취소한 주문의 `receiver`는 `null`입니다. 보낼 일이 없는 주문에는 받는 사람의 정보를 알려 주지 않습니다.

```ts
type SellerShipment = Shipment & { orderId: string; orderNumber: string; orderedAt: string; canceledAt: string | null; buyerName: string; receiver: Receiver | null; items: OrderItem[]; repairShop: string | null }; // repairShop은 밑단을 줄일 수선집. 줄일 옷이 없으면 null
type Insights = {
  viewed: number; tried: number; carted: number; bought: number; // 사람 수
  sizes: { size: Size; count: number }[];
  reasons: { label: string; count: number }[]; // 입어 보고 안 산 이유
  similarPrice: { low: number; high: number };
};
```

`tried`가 30명보다 적으면 화면은 사이즈별 수를 보여 주지 않습니다.

## 9. 운영자

`role`이 `operator`인 사람만 부를 수 있습니다. 아니면 403 `FORBIDDEN`입니다. 운영자로 바꾸는 주소는 없고, DB를 관리하는 사람이 직접 바꿉니다(`api/prisma/README.md`).

지금 서버에는 `/ops/shops`, `/ops/products`, `/ops/returns`가 있습니다.
- 먼저 신청하거나 올린 것부터 나옵니다. 크롤링한 옷처럼 주인이 없는 브랜드와 그 옷은 나오지 않습니다.
- 가게를 `needsInfo`나 `refused`로 바꿀 때는 `requestNote`(100자까지)가 꼭 있어야 합니다. 다른 상태로 바꾸면 `requestNote`는 지워집니다.
- 가게를 `review`로 되돌릴 때가 아니면 운영자가 본 `name`을 꼭 함께 보냅니다. 그사이 이름이 바뀌었거나, `review`가 아닌 가게를 `refused`로 바꾸려 하면 409 `SHOP_CHANGED`이고 그대로 둡니다. 새로 받아 다시 확인합니다.
- 옷을 `fix`로 바꿀 때도 `requestNote`가 꼭 있어야 하고, 판매자가 받는 `Listing`의 `requestNote`에 나옵니다. 고쳐서 다시 올리면 지워집니다.
- 운영자가 정한 반품은 되돌리지 못합니다. 손님이 부탁한 반품이 아니면 409 `NOT_DISPUTED`입니다.
- `PATCH /ops/products`는 50벌까지이고, 한 벌이라도 없으면 404 `PRODUCT_NOT_FOUND`이고 모두 그대로 둡니다.
- `updatedAt`은 운영자가 본 `Listing`의 값을 그대로 보냅니다. `selling`으로 바꿀 때 그사이 옷이나 재고가 바뀌었으면 409 `LISTING_CHANGED`이고 모두 그대로 둡니다. 새로 받아 다시 확인합니다.
- 승인한 가게를 다른 상태로 되돌리면 그 가게의 옷은 손님에게 보이지 않고 살 수도 없습니다. 다시 승인하면 그대로 나옵니다.

```
GET   /ops/home                    { shops, products, payouts, trades, reports }   남은 일의 수
* GET   /ops/shops?status=review     Page<Shop>        pendingInput이 있는 가게도 나옴
* PATCH /ops/shops/:id               { status, name?, requestNote? }   Shop
* GET   /ops/products?status=review  Page<Listing>
* PATCH /ops/products                { items: { id, updatedAt }[], status, requestNote? }   Page<Listing>
GET   /ops/returns                 Page<ReturnRequest>   손님이 확인을 부탁한 반품만
PATCH /ops/returns/:id             { status }   accepted나 refused. ReturnRequest
GET   /ops/payouts?month=2026-12   Page<Payout>
PUT   /ops/payouts/:month/confirm  그달 정산 확정 (204)
GET   /ops/trades                  Page<Trade>       이상 거래
PATCH /ops/trades/:id              { decision }   Trade
GET   /ops/reports                 Page<Report>      신고
PATCH /ops/reports/:id             { decision }   Report
GET   /ops/members                 Page<Member>      ?q=, ?role=buyer, seller
PATCH /ops/members/:id             { stopped }   Member
GET   /ops/fit-coverage            Page<{ label, percent }>   체형별 맞는 옷 비율
GET   /ops/coupons                 Page<Coupon>
PUT   /ops/new-shops/:shopId       { place, days }   새 가게 노출 (204)
DELETE /ops/new-shops/:shopId      204
GET   /new-shops                   Page<NewShop>     홈에서 씀. 로그인 필요 없음
```

승인된 가게가 고친 `pendingInput`을 받아들이면 `status`를 `approved`로 보냅니다. 받아들이지 않으면 `status`는 `approved`로 두고 `requestNote`를 함께 보냅니다. 이때 `pendingInput`은 그대로 남고, 판매자가 고쳐서 다시 보냅니다.

`decision`을 `null`로 보내면 되돌리기입니다. 상품과 입점은 `status`를 `review`로 보내면 됩니다.

```ts
type Trade = { id: string; title: string; who: string; sides: { label: string; value: string }[]; decision: "hold" | "ok" | null };
type Report = {
  id: string;
  reason: string;
  target: { kind: "review"; review: Review } | { kind: "post"; post: Post };
  decision: "keep" | "hide" | null;
};
type Member = { id: string; name: string; isSeller: boolean; joinedAt: string; orderCount: number; stopped: boolean };
type NewShop = { brand: Brand; place: "banner" | "home" | "newList"; days: 3 | 7 | 14 | 30 };
```

## 10. 껄룩이

```
* POST /clerk/messages     ClerkRequest   답은 SSE(text/event-stream)
```

화면 코드의 원본은 `web/src/features/clerk/agent-contract.ts`입니다.

- 껄룩이 서버는 받은 쿠키를 `GET /me`에 넘겨 손님과 치수를 알아냅니다.
- 마지막에 `done`이나 `error`를 꼭 보냅니다.
- 화면은 20초 동안 아무 이벤트도 못 받으면 연결을 끊습니다. 오래 걸리면 10초쯤마다 `working`을 보냅니다.
- 한 번에 여러 일을 부탁하면 `say`와 `products`가 여러 번 옵니다. 옷을 보여 준 뒤에 할 일이 남았으면 `working`을 보내고, 화면은 그때 받은 것까지 보여 줍니다. `offer`는 맨 끝에 한 번 옵니다.
- 답하는 중에 손님이 새로 말하면 화면이 앞 연결을 끊습니다.
- 대화는 두 시간 동안 말이 없으면 껄룩이 서버가 지웁니다.
- 취향은 껄룩이 서버가 직접 저장하지 않습니다. `remember` 버튼을 보내고, 손님이 누르면 화면이 `memory`를 고치지 않고 `POST /me/memories`로 보냅니다. 로그인하지 않은 손님이 누르면 저장하지 않고 가입을 안내합니다.
- 껄룩이 서버는 `GET /me/memories`가 200이나 401을 답할 때만 `remember` 버튼을 보냅니다.
- 담기와 판매자에게 묻기는 껄룩이 서버가 직접 하지 않습니다. `offer`로 버튼을 보내고, 손님이 누르면 화면이 쇼핑몰 서버를 부릅니다.

- 화면은 사진의 긴 쪽을 1024px로 줄여 보냅니다. 서버는 사진을 AI에게 보내 옷만 글로 읽고, 사진은 저장하거나 로그에 남기지 않습니다. 대화에는 읽은 글만 남습니다.
- `conversationId`는 `crypto.randomUUID()`로 만든 값만 받습니다. 로그인하지 않은 손님의 대화를 이 번호로만 구별하기 때문입니다.

답을 시작하기 전의 오류는 SSE가 아니라 1번의 `ApiError`로 보냅니다.

| 언제 | code | 뜻 |
|---|---|---|
| 답하기 전 | 400 `BAD_REQUEST` | 값이 틀림 |
| 답하기 전 | 413 `PAYLOAD_TOO_LARGE` | 본문이 3MB를 넘음 |
| 답하기 전 | 415 `UNSUPPORTED_MEDIA_TYPE` | JSON이 아님 |
| 답하기 전 | 429 `TOO_MANY_REQUESTS` | 너무 자주 보냄 |
| 답하는 중 | `REPLACED` | 같은 대화에 새 말이 옴 |
| 답하는 중 | `PHOTO_REFUSED` | 사진을 받을 수 없음 |
| 답하는 중 | `TOO_SLOW` | 60초 안에 답하지 못함 |
| 답하는 중 | `CLERK_FAILED` | DB가 답하지 않음. AI가 답하지 않으면 오류 대신 `say`와 `offer`로 답함 |

```ts
type ClerkRequest = {
  conversationId: string;
  text: string;
  imageUrls: string[]; // 세 장까지. 화면이 줄인 사진의 data URL(JPG, PNG, WEBP)이나, 껄룩이 서버의 IMAGE_ORIGINS에 있는 사진의 주소. 없으면 []
  page: {
    path: string;
    productId?: string; // productId, size, colorName은 상품 화면에서만 옴
    size?: Size;
    colorName?: string;
    visibleProductIds: string[]; // 화면에 보이는 상품, 위에서부터
  };
};

type ClerkEvent =
  | { type: "working"; text: string }
  | { type: "say"; text: string; basis?: { label: string; value: string } }
  | { type: "products"; productIds: string[] }
  | { type: "compare"; productIds: string[]; rows: { label: string; values: (string | null)[] }[]; pick: string | null } // 앞에 보여 준 옷을 견준 표. 세 벌까지, values는 productIds와 같은 순서, 모르는 값은 null. pick은 권하는 상품 번호. say 뒤에 옴
  | { type: "notFound"; conditions: string[] } // 옷을 하나도 못 찾았을 때 알아들은 조건. 예: ["검은색", "코트"]. say 뒤에 한 번, 조건이 없으면 안 옴
  | { type: "go"; path: string }
  | { type: "point"; target: { kind: "product"; productId: string } | { kind: "size"; size: Size } | { kind: "sizeTable" } }
  | { type: "offer"; offers: ClerkOffer[] }
  | { type: "done" }
  | { type: "error"; code: string; message: string }; // 손님에게는 안 보임

type ClerkOffer = { label: string } & (
  | { kind: "addToCart"; item: NewCartItem }
  | { kind: "wear"; item: NewCartItem }
  | { kind: "askSeller"; productId: string; topic: string; title: string; question: string }
  | { kind: "remember"; memory: MemoryInput }
  | { kind: "open"; path: string }
  | { kind: "say" } // 누르면 label이 손님 말로 전송됨
);
```

```
data: {"type":"working","text":"사이즈를 재 보고 있어요"}

data: {"type":"say","text":"S가 맞아요."}

data: {"type":"done"}

```

### 껄룩이 서버가 쇼핑몰 서버에서 받는 것

껄룩이 서버는 손님, 취향, 재고, 장바구니를 쇼핑몰 서버에서 받습니다. 손님에 대한 것은 받은 쿠키를 그대로 넘겨서 부릅니다.

```
GET  /me                       손님과 치수
GET  /me/memories              기억하는 취향            맞춤 추천을 켠 회원이 옷을 찾을 때와 `remember` 버튼을 보내기 전에 부름
GET  /cart                     Page<CartItem>           담은 옷에 대한 질문을 눌렀을 때만 부름. 읽기만 하고 로그와 대화에 남기지 않음
GET  /products/:id             ProductDetail            색 이름이 없는 옷의 색과 재고. 쿠키 없이 부름
POST /recommendations/rank     { productIds }   Page<RankedProduct>   손님의 취향 순서로 다시 세우기
GET  /products/changes         ?since=          Page<ProductChange>   바뀐 가격과 재고
GET  /products/:id/reviews     Page<Review>             파는 옷의 후기. 1시간마다 모두 받아 별점과 의견을 셈. 5번
```

```ts
type RankedProduct = {
  productId: string;
  reason:
    | { kind: "taste"; tags: string[] }          // 손님이 좋아하는 특징
    | { kind: "together"; productId: string }    // 이 옷과 같이 많이 산 옷
    | { kind: "popular" }
    | { kind: "new" }
    | null;                                      // 순서를 바꾸지 않음
};
type ProductChange = {
  productId: string;
  product: Product | null; // 그만 파는 옷이면 null. 찾기에서 뺌
  stock: Stock[];
  changedAt: string;
};
```

취향 순서

- `productIds`는 200개까지입니다. 나누지 않고 한 번에 다 줍니다. 팔지 않는 옷은 뺍니다.
- 행동 기록과 기억하는 취향으로 계산합니다. `likes`가 `false`인 조건에 맞는 옷은 빼지 않고 뒤로 보냅니다.
- 조건에 맞는 옷을 찾는 일은 껄룩이 서버가 하고, 여기서는 순서만 바꿉니다.
- 로그인하지 않았거나 `personalized`가 `false`면 보낸 순서 그대로 주고 `reason`은 `null`입니다.

바뀐 가격과 재고

- 껄룩이 서버가 1분마다 부릅니다. 이름, 사진, 가격, 재고가 바뀌었거나 새로 팔거나 그만 파는 옷이 먼저 바뀐 것부터 나오고, 바뀐 시각이 같으면 번호 순서입니다. 가게의 입점 승인이 바뀌면 그 가게의 판매 중인 옷도 바뀐 옷으로 나옵니다.
- `since`를 안 보내면 지금 파는 옷을 모두 줍니다. 껄룩이 서버는 켤 때, 검색 표를 다시 만든 뒤, 1시간마다 이렇게 부릅니다.
- `since`를 보내면 그 시각이나 그 뒤에 바뀐 옷을 줍니다. 그만 파는 옷은 `product`가 `null`이고 `stock`이 빈 배열입니다. 한 번도 판 적이 없는 옷은 나오지 않습니다.
- 다음 쪽을 부를 때는 `cursor`와 함께 `since`를 다시 보냅니다. `limit`은 1번과 같고, `total`은 쪽과 상관없이 조건에 맞는 옷의 수입니다. `since`, `limit`, `cursor`가 틀리면 400입니다.
- 다음에는 마지막으로 받은 `changedAt`에서 1분을 뺀 값을 `since`로 보냅니다. 동시에 바뀐 옷을 놓치지 않기 위해서입니다. 같은 옷이 또 올 수 있으니 `productId`로 덮어씁니다.
- 손님에게 보여 주는 재고는 화면이 쇼핑몰 서버에서 다시 받습니다.

## 11. 체형 분석

앞모습과 옆모습 사진 두 장으로 몸 치수를 잽니다. 서버는 `body-3d/`에 있고, 내 컴퓨터에서는 `http://localhost:8000`입니다. 화면이 아니라 쇼핑몰 서버가 부르는 것으로 만들었습니다. 이 서버는 로그인과 DB를 모르고, 치수만 돌려줍니다.

```
POST /measure     MeasureRequest     MeasureResult
GET  /health                         { ok: true }
```

```ts
type MeasureRequest = {
  info: BodyProfileInput["info"]; // 성별, 키, 몸무게, 나이. 모두 필요함
  front: string; // 앞모습. JPG나 PNG를 base64나 data URL로. 한 장에 10MB까지
  side: string;  // 옆모습
};
type MeasureResult = {
  body: {
    heightCm: number; // 받은 키 그대로
    shoulderCm: number;
    chestGirthCm: number;
    waistGirthCm: number;
    hipGirthCm: number;
    inseamCm: number | null; // 15~250. 재지 못했으면 null
    armLengthCm: number | null;  // 어깨 끝에서 손목까지. 재지 못했으면 null
    thighGirthCm: number | null; // 지금은 늘 기본 정보로 짐작한 값
  };
  outline: Outline | null; // 사진으로 구한 윤곽. 없으면 null
  limbWidths: LimbWidths | null; // 2번의 LimbWidths. 사진을 쓰지 못했으면 null
  photoParts: (BodyPart | "armLengthCm" | "thighGirthCm")[]; // 사진을 써서 구한 부위. outline과 limbWidths는 들어가지 않고, 여기에 없는 값은 기본 정보로 짐작한 값
  errorCm: {              // 평균 오차. 모르면 null
    shoulderCm: number | null;
    chestGirthCm: number;
    waistGirthCm: number;
    hipGirthCm: number;
    inseamCm: number | null;
    armLengthCm: number | null;
    thighGirthCm: number | null;
  };
};
```

- `body`의 `inseamCm`은 `null`이거나 15~250cm입니다. 껄룩이 서버가 읽는 범위입니다.
- `armLengthCm`, `thighGirthCm`, `outline`, `limbWidths`는 없거나 `null`이어도 됩니다. `limbWidths`가 있으면 다섯 칸이 모두 있어야 하고, 재지 못한 칸은 `null`입니다. 너비, 두께, 길이는 0보다 크고 300보다 작고, `levels`는 0보다 크고 2보다 작으며 윤곽의 배열은 셋 다 20개입니다. `levels`는 어깨 관절이 0, 골반 관절이 1인 비율이고, `frontWidthCm`은 그 높이에서 앞모습의 너비, `sideDepthCm`은 옆모습의 두께입니다.
- 팔 길이가 기본 정보로 짐작한 값과 1.3cm 넘게 다르면 `armLengthCm`과 `errorCm.armLengthCm`은 `null`이고 `photoParts`에서 빠집니다.
- `limbWidths`는 옷 위로 잰 값입니다. 몸에 붙는 옷에서는 위팔, 손목, 종아리의 너비가 줄자로 잰 둘레를 3.14로 나눈 값과 평균 0.2~0.7cm 달랐습니다. 긴소매 평상복에서는 위팔과 손목이 2~3cm 넓었습니다. 서버는 두꺼운 옷인지 알지 못합니다.
- 평상복에서는 다섯 명에 한 명쯤 위팔을 재지 못했습니다. 팔을 몸에서 떼고 찍어야 합니다. 이때도 나머지 값은 그대로 줍니다.
- 허벅지둘레는 기본 정보로 짐작한 값이라 `photoParts`에 들어가지 않고, 쇼핑몰 서버는 저장하지 않습니다.
- 사진으로 구한 다리 안쪽 길이가 기본 정보로 짐작한 값과 1.6cm 넘게 다르면 `inseamCm`과 `errorCm.inseamCm`은 `null`이고 `photoParts`에서 빠집니다. 둘레와 윤곽은 그대로 줍니다.
- 사진을 쓰면 `photoParts`는 어깨, 가슴, 허리, 엉덩이, 다리 안쪽, 팔 길이입니다. 사진으로 구한 둘레가 짐작한 값과 7cm 넘게 다르면 사진을 잘못 잰 것으로 보고, 어깨와 세 둘레를 모두 짐작한 값으로 주며 `photoParts`는 `[]`, `inseamCm`, `armLengthCm`, `outline`, `limbWidths`는 `null`입니다. 사진 속 어깨 관절로 구한 어깨너비가 기본 정보로 구한 값과 2.5cm 넘게 다르면 어깨는 기본 정보로 구한 값을 주고, `photoParts`에서 어깨를 빼며 `errorCm.shoulderCm`은 `null`입니다. 이때 나머지는 사진으로 구한 값을 그대로 씁니다.
- `photoParts`에는 사진으로 구한 부위의 이름만 들어가고 `outline`과 `limbWidths`는 넣지 않습니다. `photoParts`에 있는데 값이 없거나 `null`이면 쇼핑몰 서버는 모양이 틀린 것으로 보고 503 `BODY_SERVER_UNAVAILABLE`을 답합니다.
- 쇼핑몰 서버는 `photoParts`에 있는 부위만 사진으로 잰 값(`photo`)으로 저장합니다.
- 나이는 18~90세, 키는 140~200cm, 몸무게는 30~150kg만 받습니다.
- 평균 오차는 가슴 2.2cm, 허리 2.6cm, 엉덩이 1.6cm, 어깨 1.0~1.1cm, 다리 안쪽 1.4cm, 팔 길이 1.2cm입니다. 촬영실 사진으로 잰 값이고, 드물게 30cm 넘게 틀립니다. 휴대폰 사진의 오차는 모릅니다. 다리는 한 명만 견줬고 2~4cm 길게 나왔습니다.
- 그래픽카드가 없으면 8코어로 10초쯤, 2코어로 19초쯤 걸리고 메모리를 2.7GB까지 씁니다(#78). 한 번에 한 사람씩 잽니다.
- 사진은 메모리에서만 다루고, 답을 보내면 버립니다. 파일과 로그에 남기지 않습니다.
- 손님 체형의 3D 파일(GLB)은 아직 주지 않습니다. 30일 발표에는 미리 정한 체형 10개를 씁니다.

| 상태 | code | 언제 |
|---|---|---|
| 400 | `BAD_REQUEST` | 값이 빠지거나 범위를 벗어남. `details`는 틀린 칸의 이름 배열(`["info.age"]`) |
| 413 | `PAYLOAD_TOO_LARGE` | 사진 한 장이 10MB를 넘음 |
| 422 | `PHOTO_UNREADABLE` | JPG나 PNG 사진이 아님 |
| 422 | `PERSON_NOT_FOUND` | 사진에 사람이 없음 |
| 422 | `BODY_TOO_SMALL` | 몸이 너무 작게 나옴 |
| 422 | `BODY_CROPPED` | 머리나 발이 잘림 |
| 422 | `OUTLINE_NOT_FOUND` | 몸의 윤곽이나 몸통의 너비를 재지 못함 |
| 422 | `WRONG_POSE` | 앞모습이나 옆모습이 아님 |

413과 422의 `details`는 `{ view: "front" | "side" | null }`입니다. 어느 사진 때문인지 모르면 `null`입니다.

사진으로 잰 값은 직접 잰 값과 따로 저장하고, 2번의 `photoParts`로 알려 줍니다. `measuredParts`에는 넣지 않습니다. 다리 안쪽 길이는 `inseam` 부위에 저장하고, 팔 길이, 윤곽, 팔다리 너비는 `photoOnly`에 저장합니다.

## 12. 3D

판매자 화면에는 만드는 중, 준비됨, 실패와 실패한 이유가 필요합니다. 손님 화면에는 옷 파일의 주소가 필요합니다.

```ts
type ModelState = {
  status: "making" | "ready" | "failed";
  reason: string | null; // 실패한 이유. "뒷모습 사진이 흐려요"
};
```

### 손님에게 보여 주는 3D

체형마다 옷을 미리 만들어 두고, 손님과 가까운 체형에 입힌 것을 보여 줍니다. 손님 몸에 바로 입히는 방법은 [아래](#사이즈를-고르면-손님-몸에-입히기)에 있습니다. 하나를 만드는 데 1분쯤 걸리고, 하나는 옷 한 벌, 사이즈 하나, 체형 하나입니다.

`GET /products/:id/model`의 답입니다. 이 주소와 모양은 초안입니다.

```ts
type ProductModel = ModelState & {
  presetId: string;          // 옷을 입힌 체형의 번호. 두 옷의 값이 같아야 겹칠 수 있음
  presetBody: Body;          // 옷을 입힌 체형의 치수. 손님의 치수가 아님
  files: {
    bodyUrl: string | null;  // 그 체형의 GLB. 옷 파일에 몸이 함께 들어 있으면 null
    garmentUrl: string;      // 옷의 GLB
    pressureUrl: string | null; // 압력 값(.bin). 바지와 원피스만 있음
  } | null;                  // ready가 아니면 null
};
```

- 옷 파일에 몸이 함께 들어 있으면 `bodyUrl`을 `null`로 줍니다. 화면은 옷 파일만 보여 줍니다. 주소를 넣으면 몸이 두 번 겹칩니다. 은기 님이 처음 줄 파일이 이 방식입니다.
- 몸과 옷이 따로면 화면은 두 GLB를 옮기거나 키우지 않고 그대로 겹칩니다. 그래서 두 파일은 단위(미터), 위쪽(Y), 앞쪽(+Z), 기준 자리가 같아야 합니다.
- 파일을 화면과 다른 주소에 두면 그 서버가 화면 주소의 요청을 허용(CORS)해야 합니다.
- 가까운 체형은 서버가 손님의 `bodyProfile`로 고릅니다. 로그인하지 않았으면 401, 체형을 넣지 않았으면 409 `BODY_REQUIRED`입니다.
- 한 손님에게는 어느 옷이든 같은 체형을 고릅니다. 상의와 바지는 파일이 따로라서, 화면이 두 옷을 각각 받아 한 체형 위에 겹칩니다. 체형이 다르거나 옷 파일에 몸이 함께 들어 있으면 겹칠 수 없습니다.
- 그 체형으로 만든 파일이 없으면 404 `MODEL_NOT_FOUND`입니다. 다른 체형의 것을 대신 주지 않습니다.
- 지금은 미리 만들어 둔 파일의 목록에서 찾아 답합니다. 그래서 `status`는 늘 `ready`이고 `pressureUrl`은 늘 `null`입니다. 목록을 적는 방법은 `api/README.md`에 있습니다.
- 화면에는 "비슷한 체형"에 입힌 모습이라고 적습니다.
- 허리가 몇 cm 남는지 같은 숫자는 `presetBody`가 아니라 손님의 치수로 계산합니다.
- 압력은 `presetBody`에서 계산한 값입니다. 손님의 값처럼 보여 주지 않습니다.

### 비슷한 체형의 3D 몸

`GET /me/body/model`은 손님과 비슷한 체형의 몸과 기본옷이 든 3D 파일의 주소를 답합니다. 로그인하지 않았으면 401, 체형을 넣지 않았으면 409 `BODY_REQUIRED`("체형을 먼저 넣어 주세요."), 그 체형의 몸 파일이 없으면 404 `MODEL_NOT_FOUND`("아직 3D로 만들지 않은 체형이에요.")입니다.

```ts
type BodyModel = {
  presetId: string;   // 상품 3D와 같은 체형을 고름
  presetBody: Body;   // 그 체형의 치수. 손님의 치수가 아님
  bodyUrl: string;    // 그 체형의 몸과 기본옷이 든 GLB
};
```

- 체형을 고르는 기준은 상품 3D와 같습니다. 같은 손님에게는 상품 3D와 이 주소가 같은 `presetId`를 줍니다.
- 화면은 3D 몸 아래에 누구의 몸인지 적지 않습니다. 화면을 읽어 주는 프로그램에는 손님과 키, 허리, 엉덩이, 가슴의 차이가 모두 5cm 이하면 "나와 비슷한 체형의 3D 몸", 하나라도 넘으면 "3D 아바타"라고 알립니다. 몸 파일에는 기본옷이 이미 들어 있고, 화면은 옷을 더 입히지 않습니다.
- 치수 숫자와 핏은 `presetBody`가 아니라 손님의 치수로 계산합니다.

### 3D 서버

| 채울 것 | 답 |
|---|---|
| 옷 만들기를 부탁하는 주소와 메서드 | (초안) 쇼핑몰 서버가 3D 서버에 `POST /garments`로 부탁하고 `{ id }`를 바로 받음(202). 아직 없음. 지금은 사람이 명령어로 만들어 S3에 올림 |
| 꼭 필요한 값(사진, 치수, 원단) | 필수: 옷만 나온 앞면 사진, 옷 종류, 성별, 사이즈별 치수. 선택: 뒷면 사진(없으면 앞면으로 대신함), 혼용률, 무게(g/m²) |
| 다 됐을 때 알려 주는 방법 | (초안) 쇼핑몰 서버가 2초마다 `GET /garments/:id`로 확인. 답은 `ModelState` |
| 결과 파일의 형식과 나누는 단위(상품마다, 사이즈마다, 색마다) | GLB. 체형, 상품, 색, 사이즈마다 하나. 착용감 값은 `.bin` 파일로 따로 줌 |
| 실패하는 경우의 종류 | 사진에서 옷을 못 찾음, 바지인데 다리가 갈라져 보이지 않음, 상의 소매와 몸통이 붙어 있음, 아직 만들 수 없는 옷 종류, 사진이 너무 큼, 계산 오류. 옷이 몸보다 작은 것은 실패가 아니라 `ready` |
| 화면이 옷을 입히려면 `Body` 말고 더 필요한 값 | 성별, 손님 체형의 3D 파일(GLB). 체형 분석이 만든 것을 씀 |
| 핏 결과(여유, 압력)를 주는지, 어떤 모양인지 | 줌. 여유는 부위마다 `{ garment, body, ease }`(cm). 압력은 옷의 점마다 kPa 값이고 서기, 걷기, 계단, 앉기, 뛰기로 나뉨. 상의, 바지, 원피스에 있음. 상품 화면에는 아직 보내지 않고 `/fitting/` 화면이 직접 읽음 |
| 이 표의 담당 | 은기(3D 전체). 옷 사진과 치수가 든 DB는 동환 |

### 피팅 서버: 내 치수로 옷 입히기

손님의 치수로 몸을 만들고 그 몸에 옷을 입힌 GLB를 줍니다. 코드는 `3D_graphics` 저장소의 `pipeline.py serve`입니다. 아래는 2027-01-01에 셔츠, 재킷, 바지 한 벌씩 불러 보고 적었습니다. 쇼핑몰 서버와는 아직 잇지 않았습니다.

```
GET /fit?product=&size=&gender=&height=&weight=&waist=     FitResult (200)
GET /asset/:file                                           GLB (200)
```

| 값 | 필수 | 설명 |
|---|---|---|
| `product` | O | 3D 옷의 번호(`satur_4727`). 상품의 UUID가 아님. S3의 `products.json`에서 그 상품의 `garment` |
| `size` | O | 치수표의 사이즈. `S(28)`처럼 적은 것은 `S-28` |
| `gender` | O | `f` 여자, `m` 남자, `k` 아동 |
| `height`, `weight` | O | 키 140~200cm, 몸무게 35~160kg. 아동은 100~165cm, 14~70kg |
| `waist` | | 허리둘레 50~150cm. 없으면 키와 몸무게로 어림함 |
| `chest`, `hip` | | 가슴둘레, 엉덩이둘레. 60~150cm |
| `arm` | | 어깨에서 손목까지의 팔 길이. 35~75cm |

```ts
type FitResult = {
  product: string; name: string; size: string;
  version: number;           // 옷을 고쳐 다시 만들 때마다 오름
  body: string;              // "167cm/57kg"
  glb: string;               // "/asset/….glb". 몸과 옷이 함께 들어 있음
  fit: Record<string, { garment: number; body: number; ease: number }>; // 부위마다 옷, 몸, 여유(cm)
  notes: string[];           // 만드는 사람이 보는 글. 손님에게 보여 주지 않음
  cached: boolean;           // 전에 만들어 둔 것이면 true
  outdated: boolean; message: string;
  avatar_new: boolean; avatar_seconds: number; garment_seconds: number;
};
```

- **걸리는 시간:** 코어 2개에서 새 몸에 입힐 때 38초, 같은 몸의 다른 사이즈가 23초, 만들어 둔 것이 0.01초였습니다(셔츠). 만들어 둔 몸에 입힐 때 재킷은 16초, 바지는 6초였습니다. 다 만들 때까지 답하지 않으므로 기다리는 시간을 60초보다 길게 둡니다.
- **한 번에 하나:** 요청을 차례로 처리합니다. 둘이 함께 부르면 두 번째는 앞의 것이 끝난 뒤에 시작합니다.
- **틀린 값:** 400과 `{ error: "없는 사이즈: XS (가능: M, L, XL, 2XL)" }`. 여자 옷을 남자 몸에 부르면 400과 `{ error: "이 상품은 f 전용" }`입니다. 남자 옷을 여자 몸에 불러도 같습니다. 이 서버의 오류에는 아직 `code`가 없습니다. 쇼핑몰 서버가 맞춰서 바꿉니다. 없는 파일은 404입니다.
- **개인 정보:** 치수가 주소에 들어가므로 로그에 남을 수 있습니다. 손님에게 열기 전에 `POST`의 본문으로 바꿉니다.
- **이을 때 할 것:** 지금은 그 컴퓨터 안(`127.0.0.1`)에서만 열리고 로그인 확인이 없습니다. 밖에 바로 열지 말고, 쇼핑몰 서버가 로그인한 손님의 치수로 부르고 답을 전합니다.

아직 안 되는 것은 아래와 같습니다.

| 안 되는 것 | 지금은 |
|---|---|
| 어깨너비, 다리 길이, 높이마다 잰 너비와 두께로 몸 맞추기 | 키, 몸무게, 가슴, 허리, 엉덩이, 팔 길이만 씀. 너비와 두께는 아래의 `publish.py --live`만 씀 |
| 새로 만든 몸의 착용감(압력) | `fit`의 여유만 줌. 압력은 미리 만든 체형에만 있음 |
| 판매자가 올린 사진으로 바로 옷 만들기 | 사람이 `from_db.py`와 `pipeline.py sync`로 만듦 |
| 후드, 가디건, 블라우스, 원피스를 DB에서 가져와 만들기 | 건너뜀 |

### 사이즈를 고르면 손님 몸에 입히기

`3D_graphics` 저장소의 `publish.py --member 이메일 --live`를 컴퓨터 한 대에 켜 두면 합니다. 위의 `GET /fit`을 거치지 않고, 새 주소도 없습니다. 화면, DB, S3로만 이어집니다.

1. 손님이 체형을 저장하면 `body_profiles`와 `body_measurements`를 읽어 몸을 만듭니다. 줄자로 잰 둘레를 사진으로 잰 둘레보다 먼저 씁니다. 사진에서 잰 너비와 두께(`photoOnly`의 `outline`)가 있으면 함께 씁니다.
2. 손님이 사이즈를 고르면 화면이 `POST /products/:id/tries`를 보냅니다. 프로그램은 1시간 안의 입어 본 기록과 장바구니를 새것부터 읽어 그 사이즈를 먼저 만들고, 쉬는 동안 옆 사이즈를 만듭니다.
3. 만든 GLB와 목록을 S3에 올립니다. 손님의 몸은 목록에서 `z`입니다.
4. 화면은 사이즈를 고른 뒤 3분 동안 목록을 5초마다 다시 읽습니다.

- **걸리는 시간:** 코어 2개인 시험용 컴퓨터에서 몸 9초, 셔츠 한 사이즈 24초였습니다. 실제 사이트와 DB로는 아직 재지 않았습니다.
- **한 번에 한 명:** 켤 때 정한 회원 한 명만 봅니다. 체형을 다시 저장하면 새 손님으로 보고, 앞 손님의 옷을 목록에서 뺍니다. S3에 올린 앞 손님의 파일은 지우지 않습니다.
- **착용감:** 이렇게 만든 옷에는 착용감 값이 없습니다.
- **만들지 못할 때:** 사진이나 치수가 없는 옷은 건너뜁니다. 화면에는 아직 알리지 않습니다.

## 13. 파일 올리기

```
POST /uploads     { purpose, contentType, sizeBytes }   { uploadUrl, fileUrl } (201)
```

화면은 받은 `uploadUrl`에 파일을 `PUT`으로 올리고, 다른 주소에는 `fileUrl`을 보냅니다. 파일이 쇼핑몰 서버를 거치지 않습니다.

- `purpose`: `product`, `banner`, `document`, `closet`, `clerk`, `body`
- `document`는 올린 판매자와 운영자만, `body`는 본인과 체형 분석 서버만 봅니다. 두 가지는 서버가 답할 때마다 잠깐만 열리는 주소를 새로 만들어 줍니다.
- 사진과 파일의 주소를 받는 곳에서는 여기서 받은 `fileUrl`만 받습니다. 다른 주소이거나 남의 비공개 파일이면 400 `BAD_REQUEST`입니다.
- `clerk`는 한 장에 5MB까지, JPG, PNG, WEBP만 받습니다.
- 너무 크면 413 `PAYLOAD_TOO_LARGE`, 받지 않는 형식이면 400 `BAD_REQUEST`

## 14. 아직 안 정한 것

지금 명세는 "우선 이렇게" 칸대로 적었습니다.

| 정할 것 | 우선 이렇게 | 같이 정할 사람 |
|---|---|---|
| 간편 로그인 | 주소를 적지 않음 | 소망 |
| 결제 방식 | 화면의 "결제하기"를 누르면 바로 결제된 것으로 봄 | 팀 |
| ~~껄룩이 서버의 주소~~ | 정함(2026-12-25). 화면이 `NEXT_PUBLIC_CLERK_URL`로 따로 부름 | 준호 |
| 룩로그와 친구에게 나가는 몸 치수 | `Body`를 그대로 줌. 화면에 안 보여도 응답에는 남의 둘레가 들어 있음 | 팀 |
| 사진 저장하는 곳 | S3와 R2 모두 13번 방식으로 됨. 크롤링한 옷의 사진은 정할 때까지 앱 서버에 둠(`deploy/HANDOFF.md`) | 팀 |
| 파일의 최대 크기와 받는 형식 | `clerk`만 정함. 나머지도 정하면 13번에 `purpose`마다 적음 | 팀 |
| 사진으로 찾기, 사진 속 옷 알아보기 | 쇼핑몰 서버가 받음. 사진을 읽는 AI는 준호 님 코드를 쓸지 정해야 함 | 준호 |
| 판매자 자료 읽기 AI, 쇼핑몰 관리자 계정 연결 | 읽기만 적고 계정 연결은 적지 않음 | 소망 |
| 반품을 신청할 수 있는 기간, 돌려보내는 배송비를 누가 내는지 | 막지 않고 적지 않음 | 팀 |
| 판매자가 주문의 일부만 취소했을 때 돌려주는 돈 | 결제를 붙이기 전이라 돌려줄 돈을 계산하지 않음. 주문의 금액은 주문한 때의 값 그대로임 | 팀 |
| 수선한 옷이 불량이거나 다른 옷이 왔을 때 | 다른 수선한 옷처럼 반품을 받지 않음 | 팀 |
| 수수료, 수선비, 배송비, 쿠폰 금액 | 화면의 임시 값(10%, 3,000원, 0원) | 팀 |
| 수수료를 쿠폰 할인 전 값으로 셀지, 뒤 값으로 셀지 | 적지 않음 | 소망 |
| 쿠폰을 쓴 주문에서 일부만 반품할 때 돌려주는 돈 | 할인을 옷값에 비례해서 나눈 뒤 돌려줌 | 소망 |
| 해외 옷의 원화 가격(환율을 어디서 받고 언제 바꿀지) | 정할 때까지 팔지 않음(`products.currency`가 `KRW`가 아니면 DB가 `selling`을 거절). 팔게 만들면 `약 890,000원 (£480)`처럼 원화를 앞에 보여 주고, 정렬, 비교, 필터도 원화 가격으로 함 | 준호, 소망 |
| 옷의 무게 | 3D를 만들 때 있으면 씀(12번). 지금은 판매자 화면과 `ListingInput`에 없음 | 은기, 소망 |
| 유니섹스 옷을 어느 체형에 입혀 만들지 | 적지 않음. 3D는 옷의 성별이 꼭 필요함(12번) | 은기 |
| 아동복 | `gender`에 넣지 않음. 모아 둔 옷에는 아동복도 있음 | 팀 |
| 어느 사진이 앞면이고 뒷면인지 | 3D는 옷만 나온 앞면 사진이 꼭 필요함(12번). `imageUrls`는 주소만 있어서 구분할 수 없음 | 은기, 소망 |
| 상의와 바지를 겹칠 때 서로 뚫고 나온 곳 | 정함. 화면에서 천을 계산할 때 안쪽 옷 밖으로 밀어냄. 빠르게 움직이면 조금 남을 수 있음 | 은기 |
| 가까운 체형을 고르는 기준 | 성별이 같고 키가 범위에 드는 체형 가운데 치수 차이를 모두 더한 값이 가장 작은 체형. 부위마다 가중치를 둘지는 아직 정하지 않음 | 은기, 무헌 |
| 손님 몸에 맞춰 3D를 새로 만드는 시기 | 체형을 저장하면 몸을, 사이즈를 고르거나 장바구니에 담으면 옷을 만듦(12번). 여러 손님을 함께 받는 방법은 정하지 않음 | 은기, 소망 |
| 핏 계산을 어디서 하는지 | 화면과 서버가 같은 식을 씀. 서버는 `fit` 조건에 필요함 | 은기, 소망 |
| 바지의 안쪽 기장 | `null`. 모아 둔 옷의 치수표에는 총장과 밑위만 있음. 이 값이 없으면 길이와 밑단 줄이기를 계산할 수 없음 | 은기, 소망 |
| 오늘 뭐 입지, 추천 키워드 | 화면에 적어 둔 예시라 주소를 적지 않음 | 준호, 소망 |
| 판매자가 옷을 스스로 그만 팔기 | 화면에 없어서 적지 않음. 만들면 옷을 지우지 않고 `status`에 값을 더함 | 소망 |
| `types`에 쓸 옷 종류 낱말 | 기억하는 취향에는 껄룩이 서버의 낱말을 씀. `POST /recommendations/rank`에 쓸 낱말은 적지 않음. 화면은 `티셔츠`, 껄룩이 서버는 `반팔티`와 `긴팔티`를 씀. `Product`와 DB에는 옷 종류를 적는 칸이 없어서, 쇼핑몰 서버가 어느 옷이 니트인지 알 방법도 정해야 함 | 준호, 소망 |
| 행동 기록을 얼마나 오래 둘지 | 적지 않음 | 소망 |
| 회원 탈퇴, 체형 지우기 | 화면에 없어서 적지 않음 | 소망 |

입고 있는 옷, 손님마다의 최근 검색어, 옷장의 배경과 조명은 서버에 저장하지 않고 브라우저에만 둡니다.

추구미 찾기와 스타일 입어 보기에는 새 주소가 없습니다. 화면이 `GET /products`로 받은 옷을 `web/src/features/today/looks.ts`의 낱말 규칙으로 맞추고, 찾은 추구미는 `PATCH /me`의 `taste`로 저장합니다.

## 15. 화면 코드에서 바꿀 것

서버를 붙일 때 `web/`에서 같이 고칩니다.

- 판매자 주문 화면에 `orderNumber`를 보여 줍니다.
- 선물을 받을 때 색을 고르는 곳이 없고, 선물 보내기에 결제 방법과 받을 곳을 고르는 화면이 없습니다.
- 정산 화면에 쿠폰으로 깎아 준 돈이 없습니다. `coupons`를 보여 줍니다.
