# 2027-01-01 체형 서버를 그래픽카드 없이 만들어 자동 배포에 더하기

브랜치: `feature/body-aws`, 이슈 #627

## 바꾼 것
- `body-3d` 이미지를 그래픽카드 없이 도는 것으로 바꿨습니다. 11.2GB에서 3.36GB로 줄었습니다. 노트북에서는 `--build-arg TORCH=cu132`로 전처럼 만듭니다. (`body-3d/Dockerfile`)
- `develop`에 합치면 GitHub Actions가 이 이미지도 만들고, 켜지는지 본 뒤 GHCR에 올립니다. (`ci.yml`, `deploy/smoke.sh`)
- `deploy.sh`가 `web`, `api`, `clerk`처럼 끊김 없이 바꿔 켭니다. 새 버전이 안 켜지면 옛 버전이 계속 답합니다. (`deploy/deploy.sh`, `compose.yml`, `front/default.conf`)
- 로그를 `/jungmanchoo/body-3d`로 보냅니다. (`rsyslog.conf`, `cloudwatch-agent.json`, `stack.yml`)

**합쳐도 사진 재기는 아직 노트북이 합니다.** 서버에 설치하고 `BODY_SERVER_URL`을 바꾸는 일은 따로 합니다. 순서는 `deploy/README.md`의 "체형 서버를 켜고 노트북으로 되돌리기"에 있습니다.

## 사람이 정한 것
- 사진 재기를 노트북에서 AWS로 옮기고, 이미지를 GHCR에 공개합니다(D-aws-07, D-body-08). 준호가 무헌과 이야기하고 정했습니다.

## 고른 까닭
- **서버의 사양:** 올리지 않았습니다. 서버의 메모리 8GB 가운데 850MB만 쓰고 있고 디스크도 21GB 남았습니다.
- **코어 나누기:** 사진을 재는 동안 코어를 모두 쓰므로, 겹치면 `web`, `api`, `clerk`가 먼저 쓰게 했습니다(`cpu_shares`). 코어 수를 막으면 아무도 안 쓸 때도 느려져서 막지 않았습니다.
- **주소를 `compose.yml`에 적지 않은 것:** `BODY_SERVER_URL`을 `api.env`에 두면 코드를 고치지 않고 노트북으로 되돌릴 수 있습니다.

## 확인
Ryzen 7 5800X 데스크톱(리눅스)의 Docker에서, 서버와 같은 제한(메모리 3GB, 코어 2개)으로 아바타 그림 두 장을 보냈습니다.

| | 값 |
|---|---|
| 켜지기까지 | 17초 |
| 한 명 | 18.4초 |
| 둘이 겹칠 때 뒤 사람 | 40.6초 |
| 메모리 최고치 | 2.29GB |

- 로그에 사진과 치수가 남지 않았습니다.
- `bash deploy/smoke.sh body-3d 이미지`: 통과. 바꿔 켜는 동안 122번 물었고 모두 답했습니다.
- `bash deploy/deploy.test.sh`, `node --test deploy/aws/logs.test.mjs deploy/aws/gate.test.mjs`: 통과. 새 버전이 안 켜질 때, 되돌릴 때, 밖에서 체형 서버에 닿지 않는 것을 시험에 더했습니다.

## 확인하지 못한 것
- 그래픽카드용 이미지와의 치수 차이. 서버에 켠 뒤 같은 사진을 노트북과 AWS에 보내 견줍니다.
- 팀 서버에서 걸리는 시간, 재는 동안의 화면 속도와 메모리
