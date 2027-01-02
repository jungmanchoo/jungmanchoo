# 사진 재기를 줄 세우고 내 순서 알려 주기

쇼핑몰 서버(`api/`)의 명세입니다. 화면은 이 PR에서 고치지 않습니다. 화면을 맡은 사람은 "화면에 붙이기"만 읽으면 됩니다.

## 목표
여러 명이 한꺼번에 사진을 보내도 끊기지 않고, 기다리는 손님이 앞에 몇 명이 있는지 알 수 있습니다.

지금은 팀 서버에서 한 명에 23~25초가 걸리고 한 명씩만 재는데, `api`가 기다린 시간까지 합쳐 60초에 끊어서 세 번째 사람이 503을 받습니다. ([기록](../progress/2027-01-01-deploy-body-aws-on.md)) 60초만 늘리면 CloudFront가 90초에 끊습니다(`deploy/aws/stack.yml`의 `OriginReadTimeout`).

## 하지 않는 것
- 화면 고치기, 재는 속도 높이기, 서버 늘리기
- 줄을 DB에 저장하기. `api`를 배포하거나 다시 켜면 줄이 사라집니다.

## 동작
- `api`가 한 명씩 차례로 체형 서버에 보냅니다. 60초 제한은 자기 차례가 된 때부터 셉니다.
- 새 주소 `POST /me/body/photos/queue`는 사진을 줄에 넣고 바로 202를 답합니다. 내 상태는 `GET /me/body/photos/queue`로 봅니다.
- 지금 화면이 쓰는 `POST /me/body/photos`도 같은 줄에 섭니다. 주소와 답은 그대로이고, 다 잴 때까지 답하지 않습니다. 기다리다 새로고침하거나 창을 닫아 요청이 끊기면 줄에서 빠지고 뒷사람이 당겨집니다. 이미 재고 있는 사진은 체형 서버가 멈출 수 없어서 끝까지 재고 저장합니다.
- 한 사람은 줄에 한 번만 섭니다. 먼저 보낸 사진이 줄에 있으면 어느 주소로 또 보내도 409 `PHOTO_IN_QUEUE`입니다.

| 정한 값 | 값 | 까닭 |
|---|---|---|
| 줄의 길이 | 재는 사람까지 20명 | 뒤로 갈수록 오래 기다린다. 20번째는 8분쯤 |
| 줄에 둔 사진의 합 | 4,000만 자 | 사진을 메모리에 두는데 `api`의 메모리 한도가 300MB다 |
| `POST /me/body/photos`가 설 수 있는 자리 | 3번째까지 | 4번째는 100초쯤 걸려 CloudFront가 먼저 끊는다 |
| 줄에서 빼는 때 | 2분 동안 상태를 묻지 않음 | 창을 닫은 사람 때문에 뒷사람이 기다리지 않게. 뒤로 가려진 탭은 1분에 한 번만 물을 수 있어 그보다 길게 둔다 |
| 결과를 알려 주는 동안 | 10분 | 치수는 DB에 있고, 줄에는 됐는지와 오류만 남긴다 |

## 데이터 모양

```ts
type PhotoQueue =
  | { status: "none" }                                          // 줄에 없음
  | { status: "waiting"; ahead: number; secondsLeft: number }   // 앞에 있는 사람 수. 재고 있는 사람도 센다
  | { status: "measuring"; ahead: 0; secondsLeft: number }      // 내 사진을 재는 중
  | { status: "done" }                                          // 저장함. GET /me로 새 치수를 받는다
  | { status: "failed"; error: ApiError };                      // POST /me/body/photos의 오류와 같은 code, message, details
```

`secondsLeft`는 내 결과가 나올 때까지 남은 시간의 어림입니다. 바로 앞에 잰 사람이 걸린 시간으로 계산하고, 켠 뒤 처음에는 한 명에 25초로 봅니다. 늦어져도 1보다 작아지지 않습니다.

## 기록
사진 한 번마다 `api`의 로그에 한 줄을 남깁니다. 팀 서버에서는 CloudWatch의 `/jungmanchoo/api`에 14일 동안 있습니다.

```
photo {"userId":"회원 번호","result":"DONE","ahead":2,"waitMs":50100,"measureMs":24300}
```

| 칸 | 뜻 |
|---|---|
| `userId` | 회원 번호(UUID). 화면에서 모으는 행동 데이터와 이어 볼 때 쓴다 |
| `result` | `DONE`, 줄이 차서 거절한 `TOO_MANY_REQUESTS`, 묻지 않거나 요청이 끊겨 줄에서 뺀 `LEFT`, 나머지는 손님이 받은 오류의 `code` |
| `ahead` | 줄에 설 때 앞에 있던 사람 수 |
| `waitMs` | 줄에 선 때부터 재기 시작하거나 빠질 때까지 |
| `measureMs` | 재고 저장하는 데 걸린 시간. 재지 않았으면 `null` |

- 사진, 치수, 오류의 문구는 남기지 않습니다.
- `LEFT`는 `queue`에서는 2분이 지난 뒤 줄이 움직이거나 누가 상태를 물을 때, `POST /me/body/photos`에서는 요청이 끊긴 때 남습니다.
- 줄에 서기 전에 답하는 400, 401, `BODY_REQUIRED`, `PHOTO_IN_QUEUE`는 남기지 않습니다. 배포하면서 사라진 줄도 남지 않습니다.

## 화면에 붙이기
1. `POST /me/body/photos/queue`에 지금과 같은 `{ front, side }`를 보냅니다. 답은 202이고 `PhotoQueue`입니다.
2. `status`가 `waiting`이나 `measuring`이면 2초마다 `GET /me/body/photos/queue`를 부릅니다. 2분 넘게 부르지 않으면 줄에서 빠집니다.
3. 상태에 맞게 보여 줍니다.

| `status` | 할 일 |
|---|---|
| `waiting` | `ahead`와 `secondsLeft` 보여 주기 |
| `measuring` | 재고 있다고 보여 주기 |
| `done` | 그만 묻고 `GET /me`로 새 치수 받기 |
| `failed` | 그만 묻고 `error.message` 보여 주기 |
| `none` | 기다리던 중이었으면 줄이 사라진 것. 그만 묻고 사진을 다시 보내게 하기 |

- 접수 번호는 없습니다. 로그인한 손님의 것만 보이므로 새로고침한 뒤에도 `GET`만 부르면 이어서 볼 수 있습니다.
- `done`과 `failed`는 10분 동안 그대로 나옵니다. 화면을 처음 열 때 부르면 전에 잰 결과일 수 있습니다.
- `POST`가 바로 답하는 오류는 [`api.md`](../api.md) 2번의 표에 있습니다. 기다리는 중에 또 보내면 409 `PHOTO_IN_QUEUE`입니다.
- 화면을 모두 옮기면 `POST /me/body/photos`를 지웁니다.

## 고칠 곳
- `api/src/me/body-photos.ts`: 줄
- `api/src/me/me.controller.ts`, `api/src/body-parser.ts`: 새 주소와 5MB 한도
- `api/src/error.filter.ts`: 오류를 `{ code, message, details }`로 바꾸는 함수를 함께 씀
- `docs/api.md`

## 테스트
`api/src/me/body-photos.spec.ts`

| 상황 | 기대값 |
|---|---|
| 세 명이 잇달아 보냄 | 체형 서버에는 한 번에 한 명만. `ahead`는 0, 1, 2이고 앞사람이 끝나면 줄어듦. 끝나면 `done`이고 치수가 저장됨 |
| 체형 서버가 422를 줌 | `failed`와 그 오류. 다음 사람은 그대로 잼 |
| 기다리는 중이나, 재는 중에 끊고 또 보냄 | 어느 주소든 409 `PHOTO_IN_QUEUE`. 끝난 뒤에는 다시 받음 |
| 2분 동안 묻지 않음 | 줄에서 빠지고 체형 서버에 보내지 않음. 계속 물은 사람은 잼 |
| 20명이 찬 뒤 보냄 | 429 |
| 사진의 합이 4,000만 자를 넘음 | 429 |
| `POST /me/body/photos`를 네 번 함께 보냄 | 세 번은 200, 네 번째는 바로 429 |
| `POST /me/body/photos`로 기다리다 끊음 | 바로 줄에서 빠지고 체형 서버에 보내지 않음. 재는 중에 끊으면 끝까지 재고 저장함 |
| 성공, 오류, 거절, 떠남 | 저마다 기록 한 줄. 오류의 문구와 치수는 없음 |
| 보낸 적 없음, 로그인 안 함, 체형 없음 | `none`, 401, 409 `BODY_REQUIRED` |

## 상태
- 서버: 만듦. 팀 서버에서 여러 명이 함께 보내 보지는 않음. 손님이 끊은 것을 CloudFront가 `api`까지 전하는지도 배포 뒤에 확인해야 함
- 화면: 아직
