# 2027-01-01 사진으로 잰 다리 길이와 윤곽을 받아 저장하기 (쇼핑몰 서버)

브랜치: `feature/593-api-measures` · 이슈: #593 · 명세: `docs/specs/body-measures.md`

## 바꾼 것
- 체형 서버가 다리 안쪽 길이를 숫자로 주면 `photo`로 저장합니다. 전에는 숫자가 오면 사진 재기 전체가 503이었습니다.
- 팔, 허벅지, 윤곽을 `body_profiles`의 JSON 칸 `photo_only`에 저장하고 `BodyProfile.photoOnly`로 줍니다.
- 체형 서버 때문에 503을 답할 때 까닭을 기록합니다: `unreachable`, `bad_status`, `bad_shape`. 치수는 남기지 않습니다.
- 두 서버의 테스트가 함께 읽을 예시를 `body-3d/tests/measure-result.json`에 뒀습니다.

지금 체형 서버는 새 값을 아직 주지 않으므로, 이 PR만으로는 손님에게 보이는 값이 바뀌지 않습니다. `photoOnly`는 셋 다 `null`입니다.

## 고른 까닭
- **JSON 칸 하나:** `BodyPart` enum에 값을 더해 저장하면, 옛 서버로 되돌렸을 때 그 손님의 로그인까지 막힙니다.
- **팔과 허벅지는 `null`:** 촬영실 사진으로 식을 만들어 보니 기본 정보로 짐작한 것보다 나아졌다고 하기 어려웠습니다(팔 1.21→1.18cm, 허벅지 1.95→2.00cm). 다리는 1.54→1.42cm로 나아졌습니다. 칸은 두고 값은 비워 두기로 사람이 정했습니다.

## 확인
- `api/`의 `pnpm typecheck`, `pnpm test`, `pnpm build`, `web/`의 `pnpm typecheck`, `pnpm test`, `clerk/`의 `pnpm typecheck`가 통과했습니다.
- `photoOnly`는 본인의 `GET /me`, `PUT /me/body`, `POST /me/body/photos`에만 나옵니다. 껄룩이 서버는 `GET /me`에서 받지만 읽지 않습니다.

## 남은 것
- 체형 서버가 새 값을 주는 PR. **이 PR이 팀 서버에 배포된 뒤에 켭니다.**
- 진짜 체형 서버와 이어서 사진을 보내 보지는 않았습니다.
- 휴대폰 사진은 한 명만 줄자와 견줬고, 다리가 2~4cm 길게 나왔습니다(줄자로 잰 값도 2cm쯤 달랐습니다). 여러 사람의 오차는 모릅니다. 체형 서버를 바꾸고 사진 저장을 확인한 뒤 #593을 닫습니다.
