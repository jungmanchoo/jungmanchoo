# 2026-12-28 앱 서버의 배포와 백업 실패를 알리기

브랜치: `feature/deploy-alert`

## 바꾼 것
- `deploy/alert.sh`: 배포나 백업이 실패하면 Discord로 알립니다. 배포는 1분마다 돌아서 같은 실패가 이어지면 처음 한 번만 보내고, 한 번 성공하면 다음 실패를 다시 알립니다. 백업은 실패할 때마다 보냅니다.
- `deploy/systemd/jungmanchoo-deploy.service`, `jungmanchoo-backup.service`: 끝날 때마다 `alert.sh`를 부릅니다. 알림이 실패해도 배포와 백업의 결과는 바뀌지 않습니다. Docker가 꺼졌을 때도 시작해서 실패를 알리게 `Requires=docker.service`를 `Wants=`로 바꿨습니다.
- `deploy/install.sh`: `alert.sh`도 설치합니다.
- `deploy/deploy.test.sh`: `alert.sh`의 시험을 더했습니다.

## 까닭
- GitHub Actions의 실패는 PR 댓글로 알리지만, 그 뒤 앱 서버에서 실패하면 서버 로그에만 남았습니다. 새 버전이 켜지지 않아 되돌아가거나, 위험한 표 변경으로 멈춰도 아무도 몰랐습니다.
- Docker와 DB의 오류 내용에는 비밀번호나 서버 주소가 섞일 수 있어서 `deploy.sh`가 직접 쓴 줄만 보냅니다. 백업은 실패했다는 것만 보냅니다.
- systemd의 `OnFailure=`로도 할 수 있지만, 성공했을 때 "이미 보냈다"는 표시를 지워야 해서 성공과 실패에 모두 불리는 `ExecStopPost=`를 골랐습니다.

## 사람이 정한 것
준호가 정했습니다.

- 팀의 Slack이 아니라 준호의 Discord로 받는다.
- 합친 뒤 앱 서버에는 AI가 설치한다.

## 확인
- `bash deploy/deploy.test.sh`가 통과했습니다.
- `alert.sh`를 열 가지로 망가뜨려 보니 매번 시험이 실패했습니다(보낼 줄 거르기, 이번 실행의 기록만 고르기, 한 번만 보내기, 주소 확인과 숨기기, 배포와 백업의 표시 나누기 등).
- systemd에서 기대는 서비스가 켜지지 않을 때 `Requires=`면 `ExecStopPost=`가 불리지 않고 `Wants=`면 불리는 것을 봤습니다. AI 리뷰에서 찾은 문제입니다.
- 내 컴퓨터의 진짜 systemd와 journald로 성공, 실패, 같은 실패, 다른 실패, 시간 초과를 돌려 알림이 0, 1, 0, 1, 1번 나가는 것을 봤습니다. Discord로 보내는 `curl`만 가짜로 두었습니다. (Ubuntu 26.04, systemd 259. 서버는 systemd 255)

## 확인하지 못한 것
- 앱 서버에서 진짜 Discord로 가는지. 합치고 설치한 뒤에 시험 알림으로 봅니다.
- 앱 서버가 꺼지거나 타이머가 멈춘 것은 알리지 못합니다.
