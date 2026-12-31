# 2026-12-31 AWS 서버에 설치하기와 비밀 값 받기

브랜치: `feature/aws-install`

## 한 것
- AWS 서버에 필요한 프로그램, 스왑, 배포 파일, RDS 인증서, CloudWatch agent를 한 번에 설치합니다. AWS 서버가 아니면 아무것도 하지 않고 멈춥니다. agent는 AWS가 서명한 것만 설치합니다. 타이머는 켜지 않습니다. (`deploy/aws/install.sh`)
- Parameter Store에 넣은 비밀 값을 `/etc/jungmanchoo`의 파일로 옮겨 적습니다. 관리자만 읽을 수 있고, 바뀐 파일의 이름만 보여 줍니다. (`deploy/aws/env.py`)
- S3의 사진과 3D 파일을 줄이는 작업을 1분마다, 새벽 4시에 돌리는 설정을 더했습니다. (`deploy/aws/jungmanchoo-small@*`)
- `backup.env`에 `PGSSLROOTCERT`가 있으면 백업할 때 그 인증서로 RDS를 확인합니다. 없으면 전과 같습니다. (`deploy/backup.sh`)

## 고른 까닭
- **이미 깔린 프로그램은 그대로 두기:** 다시 설치할 때 Docker가 새 버전으로 바뀌면 켜져 있는 컨테이너가 모두 꺼집니다.
- **모르는 이름이나 빈 값이 하나라도 있으면 모두 멈추기:** 잘못 넣은 값으로 쓰던 파일의 일부만 바뀌지 않게 합니다.
- **컨테이너 안에서 시험하기:** 설치할 곳을 바꾸는 설정을 스크립트에 더하지 않아도 진짜 경로와 권한을 봅니다.
- **사진 작업의 메모리를 1GB까지 쓰기:** 앱 서버의 300MB로는 120MB짜리 3D 파일에서 작업이 죽고, 뒤의 파일도 줄이지 못했습니다. 1GB에서는 160MB짜리도 됩니다(최대 517MB 사용).

## 확인
- `python3 deploy/aws/env_test.py`, `bash deploy/aws/install.test.sh`, `bash deploy/db.test.sh`, `bash deploy/deploy.test.sh`, `python3 deploy/aws/photos_test.py`, `node --test deploy/aws/gate.test.mjs`가 통과했습니다. 같은 컴퓨터에서 도는 다른 시험과 겹치지 않게 `db.test.sh`와 `deploy.test.sh`는 컨테이너 이름을 바꾼 복사본으로 돌렸습니다.
- `env.py`, `install.sh`, systemd 파일을 24가지로 망가뜨려 테스트가 모두 실패하는 것을 봤습니다.
- 우분투 24.04 컨테이너에서 진짜 패키지, RDS 인증서, CloudWatch agent를 받아 설치했습니다. `systemctl`은 가짜였고, `systemd-analyze verify`로 새 systemd 파일을 확인했습니다. `env.py`의 요청은 진짜 `boto3`에 가짜 답을 넣어 확인했습니다.

## 확인하지 못한 것
- 진짜 EC2와 Parameter Store에서는 돌려 보지 않았습니다. CloudWatch agent는 EC2가 아니면 켜지지 않아서, 켜지는 것까지는 보지 못했습니다.
- 스왑은 가짜 명령으로만 시험했습니다.
- 진짜 3D 파일이 얼마나 큰지는 보지 않았습니다.
