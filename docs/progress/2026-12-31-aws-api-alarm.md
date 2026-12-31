# 2026-12-31 쇼핑몰 서버의 오류를 메일로 알리기

브랜치: `feature/aws-error-alarm`

## 한 것
- `api`의 로그에 `ERROR`가 나오면 메일로 알리는 알람을 더했습니다. (`deploy/aws/stack.yml`의 `ApiErrors`, `ApiAlarm`)
- 그 줄만 세는지 보는 테스트를 넣었습니다. (`deploy/aws/logs.test.mjs`) 자원이 둘 늘어서, `AlertEmail`이 있어야 만드는 자원의 수도 고쳤습니다.
- 알림 표와 요금을 고쳤습니다. (`deploy/aws/README.md`)

까닭: `api`의 `/health`는 DB를 보지 않습니다. 그래서 DB가 끊겨 모든 답이 500이어도 `healthy`로 나오고, 알리는 것이 없었습니다.

## 고른 까닭
- **`/health`가 DB를 보게 하지 않음:** DB가 잠깐 끊겼을 때 `deploy.sh`가 멀쩡한 새 버전을 실패로 적습니다.
- **CloudFront의 5xx를 보지 않음:** 그 지표는 버지니아 리전에만 있어서 스택이 하나 더 필요합니다. 방문자가 없으면 늘지도 않습니다. 로그에는 껄룩이가 1분마다 상품을 묻는 것도 남습니다.

## 확인
- `node --test deploy/aws/gate.test.mjs deploy/aws/logs.test.mjs`가 통과했습니다. 거르는 글자, 지표 이름, 로그 그룹을 하나씩 틀리게 바꾸면 실패합니다.
- 진짜 `api` 이미지를 DB 없이 켜서 상품을 물었습니다. 연결이 거절되면 바로, DB가 아무 답도 하지 않으면 139초쯤 뒤에 `ERROR`가 남았습니다. 묻는 쪽이 먼저 끊어도 남습니다. (리눅스, Docker)
- `aws logs test-metric-filter`에서 그 줄은 걸리고 `INTERNAL_SERVER_ERROR`가 든 줄은 걸리지 않았습니다.
- `uvx cfn-lint -r ap-northeast-2`(알던 경고 W1030 하나)와 `validate-template`이 통과했습니다.

## 확인하지 못한 것
- 진짜 오류가 났을 때 메일이 오는 것
