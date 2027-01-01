# 배포 (deploy)

`develop`에 합쳐진 코드를 팀 서버에 올리는 파일입니다. 팀 서버는 2026-12-31에 AWS로 옮겼습니다. 만들기, 설치, 팀원 더하기, 비밀번호 바꾸기는 [`aws/README.md`](aws/README.md)에 있습니다. 이 문서의 "앱 서버"는 AWS의 서버이고, `tailscale serve`, DB 서버, SSH 계정, `photos` 이야기는 옛 서버의 것입니다. 이 레포는 공개되어 있으니 서버 주소, 계정 이름, 비밀번호를 여기에 적지 않습니다.

## 배포되는 순서
1. PR이 `develop`에 합쳐지면 GitHub Actions가 `web`, `api`, `clerk`, `body-3d`를 이미지로 만들고, 켜지는지 확인한 뒤 GHCR에 올립니다. 폴더의 내용이 올라가 있는 이미지와 같으면 올리지 않아서, 그 서버는 다시 켜지지 않습니다. 같은 확인을 PR에서도 먼저 합니다. 합친 뒤에 GitHub Actions가 실패하면 합쳐진 PR에 댓글이 달립니다.
2. 앱 서버가 1분마다 새 이미지를 확인합니다. 새 버전을 옛 버전 옆에 켜고, 켜지면 앞단의 nginx(`front`)가 요청을 새 버전으로 넘깁니다. 옛 버전은 하던 요청이 끝난 뒤에 끕니다(75초까지 기다립니다). 그동안 화면은 끊기지 않습니다. 합친 뒤 10분 안에 반영됩니다.
3. 새 버전이 90초 안에 켜지지 않으면 새 버전만 지웁니다. 옛 버전은 끄지 않으므로 계속 답합니다.

표를 바꾸면 옛 `api`도 새 표를 잠깐 함께 씁니다. 서버마다 컨테이너 이름은 `jungmanchoo-api-a-1`과 `jungmanchoo-api-b-1`이 번갈아 쓰이고, 평소에는 하나만 켜져 있습니다.

**공유 DB의 표도 함께 바뀝니다.** `api/prisma/migrations/`에 파일이 더해졌으면 새 `api`를 켜기 전에 백업하고 표를 바꿉니다. 실패하면 새 `api`를 켜지 않고 지금 `api`가 계속 답합니다. 칸을 지우거나 이름을 바꾸는 것처럼 값이 사라지거나 지금 `api`가 멈출 수 있는 변경은 자동으로 하지 않습니다. 그런 PR은 합치기 전에 준호에게 알립니다. 무엇을 걸러 내는지는 [`api/prisma/risky.mjs`](../api/prisma/risky.mjs)에, 멈췄을 때 할 일은 [`api/prisma/README.md`](../api/prisma/README.md)의 "자동으로 반영하지 못했을 때"에 있습니다.

이전 버전으로 돌아가도 표는 돌아가지 않습니다. 칸이나 표를 더하기만 했으면 이전 `api`도 그대로 됩니다. 정해진 값의 목록(enum)에 새 값을 더했고 그 값이 이미 저장됐으면, 이전 `api`는 그 줄이 든 목록을 읽을 때 500을 냅니다. 그때는 돌아가지 말고 고친 새 버전을 올립니다.

배포된 화면은 같은 주소의 `/api`로 쇼핑몰 서버를, `/clerk`로 껄룩이 서버를 부릅니다. 두 주소는 이미지를 만들 때 `web/Dockerfile`의 `NEXT_PUBLIC_API_URL`과 `NEXT_PUBLIC_CLERK_URL`로 정해지고, 앱 서버의 설정으로는 바꿀 수 없습니다.

## 팀원이 할 수 있는 일
- **화면 보기:** 공유받은 주소를 열고 함께 쓰는 비밀번호를 넣습니다.
- **DB 접속:** 자기 AWS 계정으로 들어와 DB를 엽니다. 방법은 [`aws/README.md`](aws/README.md#팀원-더하기)에 있습니다. DB의 비밀번호는 옮기면서 바뀌었으니 준호에게 받습니다. 데이터베이스 이름은 `jungmanchoo`입니다. 모두가 표를 바꿀 권한이 있지만, 표는 [`api/prisma/README.md`](../api/prisma/README.md)의 순서대로 PR로만 바꾸고 연습은 내 컴퓨터의 DB에서 합니다.
- **로그 보기:** `aws logs tail /jungmanchoo/web --region ap-northeast-2 --follow`처럼 봅니다. `web`, `api`, `clerk`, `body-3d`, `deploy`, `backup`, `small`이 있습니다.
- **옷 사진과 3D 파일 올리기:** S3에 올립니다. 방법은 [`aws/README.md`](aws/README.md#팀원-더하기)에 있습니다.

공유 DB에는 가짜 데이터만 넣습니다. large object는 백업되지 않으니 쓰지 않습니다.

## 관리자가 하는 일
아래 명령은 앱 서버에서 실행합니다.

| 할 일 | 명령 |
|---|---|
| 배포 상태 보기 | `systemctl list-timers 'jungmanchoo-*'`, `sudo docker ps` |
| 이전 버전으로 돌아가기 | `sudo /srv/jungmanchoo/deploy.sh rollback web` |
| 실패한 버전 다시 시도 | `sudo /srv/jungmanchoo/deploy.sh retry web` |
| `compose.yml`, `api.env`, `clerk.env`를 고친 뒤 반영 | `sudo /srv/jungmanchoo/deploy.sh restart api` |
| 지금 백업하기 | `sudo systemctl start jungmanchoo-backup` |
| 팀원 계정 만들기, 지우기 | `sudo /srv/jungmanchoo/accounts.sh add 이름`, `remove 이름` |

- 새 버전이 다 켜지기 전에 서버나 배포가 꺼지면 그 버전은 실패한 것으로 기록하고 옛 버전을 그대로 둡니다. 다시 올리려면 `retry`를 씁니다.
- DB가 꺼졌거나 `clerk.env`가 틀려서 실패했으면, 원인을 고친 뒤 `retry`를 씁니다. 그 폴더가 바뀔 때까지 새 이미지가 올라오지 않아서, 다른 PR을 합쳐도 다시 시도하지 않습니다.
- Dockerfile의 `node:22-slim` 같은 바탕 이미지의 보안 수정은 그 폴더가 바뀔 때 함께 들어옵니다. 바로 넣으려면 폴더의 파일을 하나 고친 PR을 합칩니다.
- 한 번도 정상으로 켜진 적이 없는 서버는 `restart`로 켜지지 않습니다. 고친 뒤 `retry`를 쓰면 1분 안에 다시 켭니다. 한 번 실패하면 그 뒤로는 1분마다 "실패한 새 버전을 건너뜁니다"만 로그에 남습니다.
- `clerk.env`를 고쳤으면 바로 `restart clerk`를 실행합니다. 파일이 없으면 껄룩이만 켜지지 않지만, `KEY = 값`처럼 이름 뒤에 빈칸이 있으면 `web`과 `api`의 배포까지 멈춥니다.
- 배포와 백업의 결과는 팀 워크스페이스 kjg-t1의 "배포" 화면에 나옵니다. 실패하면 준호에게 kjg-t1 알림이 가고, 같은 실패는 하루에 한 번만 알립니다. 앱 서버가 꺼졌거나 타이머가 멈추면 알림은 없고, 화면에 "소식 없음"으로 나옵니다. kjg-t1은 DB 서버에서 돌아서, DB 서버가 꺼지면 둘 다 볼 수 없습니다. 켜진 뒤에 몇 번이고 꺼졌다 켜지는 서버는 알리지 못합니다. 알림이 없어도 `docker ps`에 `healthy`가 아닌 것이 있거나 `/var/backups/jungmanchoo`의 가장 새 파일이 26시간보다 오래됐으면 로그를 확인합니다.
- `/var/log/jungmanchoo`의 기록은 앱 서버의 다른 계정도 써 넣을 수 있습니다. 정확한 기록은 `sudo journalctl -u jungmanchoo-deploy`로 봅니다.
- 로그에 "둘 다 켜 둡니다"가 나오면 요청이 새 버전으로 넘어갔는지 확인하지 못한 것입니다. 화면은 계속 답하고, 1분마다 다시 시도합니다. 이때 `rollback`을 쓰면 넘기다 만 새 버전만 버립니다. 계속 나오면 `sudo docker logs jungmanchoo-front-1`을 봅니다.
- `front`의 오류 기록에는 손님의 주소가 남아서 `/var/log/jungmanchoo`에 두지 않습니다. 관리자가 `sudo journalctl CONTAINER_TAG=jungmanchoo-front`로 봅니다.
- 팀원이 나가면 Tailscale 공유를 끊고, 정책에서 빼고, 앱 서버와 DB 서버의 계정을 지웁니다.

### 앞단 설정 바꾸기
`front/default.conf`를 고쳤으면 설치한 뒤 다시 읽게 합니다. 끊기지 않습니다.

```bash
sudo docker exec jungmanchoo-front-1 nginx -t  # 틀린 곳이 있으면 여기서 멈춥니다
sudo docker exec jungmanchoo-front-1 nginx -s reload
```

`compose.yml`의 `front`를 고쳤으면 `front`를 다시 만들어야 합니다. 이때는 화면이 몇 초 끊깁니다. `deploy.sh`는 켜져 있는 `front`를 다시 만들지 않습니다.

```bash
sudo docker compose -f /srv/jungmanchoo/compose.yml up -d --no-deps --wait front
```

### 발표할 때 자동 배포 끄기
발표하는 동안 화면이 새 버전으로 바뀌지 않게 자동 배포를 끕니다. AWS 서버에서는 자동 멈춤부터 끕니다([`aws/README.md`](aws/README.md)의 "서버 멈추고 켜기"). 서버가 멈췄다 켜지면 자동 배포도 다시 켜지기 때문입니다.

```bash
# 끄기
sudo systemctl stop jungmanchoo-deploy.timer
sudo flock /srv/jungmanchoo/state/lock true  # 돌고 있는 배포가 끝날 때까지 기다립니다
systemctl is-active jungmanchoo-deploy.timer  # inactive면 꺼진 것입니다

# 다시 켜기
sudo systemctl start jungmanchoo-deploy.timer
```

- 꺼 둔 동안 합친 PR은 다시 켠 뒤에 한꺼번에 올라갑니다.
- 꺼 둔 동안 kjg-t1의 "배포" 화면에는 "소식 없음"으로 나옵니다.
- 꺼 둔 동안에는 사이트가 답하지 않아도 메일이 오지 않습니다.
- 앱 서버를 다시 켜면 자동 배포도 다시 켜집니다.

### 껄룩이만 끄고 켜기
껄룩이가 메모리를 많이 쓰거나 잘못된 답을 하면 껄룩이만 끕니다. `web`과 `api`는 계속 자동으로 배포됩니다. `docker stop`만 하면 1분 안에 다시 켜집니다.

```bash
# 끄기
sudo mkdir -p /etc/systemd/system/jungmanchoo-deploy.service.d
printf '[Service]\nEnvironment="SERVICES=web api body-3d"\n' | sudo tee /etc/systemd/system/jungmanchoo-deploy.service.d/no-clerk.conf
sudo systemctl daemon-reload
sudo flock /srv/jungmanchoo/state/lock true  # 돌고 있는 배포가 껄룩이를 다시 켜지 않게, 끝날 때까지 기다립니다
sudo docker stop $(sudo docker ps -q --filter name=jungmanchoo-clerk-)

# 다시 켜기. 1분 안에 켜집니다
sudo rm /etc/systemd/system/jungmanchoo-deploy.service.d/no-clerk.conf
sudo systemctl daemon-reload
```

끄는 파일이 남아 있으면 껄룩이가 새 버전으로 바뀌지 않는데 알림은 없습니다. 꺼 둔 동안 `deploy.sh`를 직접 실행하면 껄룩이도 켜집니다.

### 체형 서버를 켜고 노트북으로 되돌리기
체형 서버(`body-3d`)는 로그인을 확인하지 않으므로 서버 안에서만 부릅니다. `api`는 `front`를 거쳐 `http://front:8000`으로 부르고, 서버에서 직접 볼 때는 `127.0.0.1:801`을 씁니다. 밖으로 내보내지 않습니다.

`api`가 어느 체형 서버를 부를지는 `api.env`의 `BODY_SERVER_URL`로 정합니다. 바꾸면 [`aws/README.md`](aws/README.md#서버에-설치하기)대로 Parameter Store에 넣고 `env.py`와 `restart api`를 실행합니다.

| `BODY_SERVER_URL` | 어디서 재나 |
|---|---|
| `http://front:8000` | AWS 서버 |
| 노트북의 Tailscale 주소 | 무헌의 노트북. 노트북에서 [`body-3d/README.md`](../body-3d/README.md)대로 켜 두어야 합니다 |

바꾸기 전의 값은 Parameter Store에 남아 있습니다. `aws ssm get-parameter-history --name /jungmanchoo/env/api.env`로 번호를 보고, 비밀 값이 화면에 나오지 않게 파일로 받습니다.

처음 켤 때는 이 순서로 합니다. 이미지를 받지 못하면 1분마다 실패하므로, GHCR의 `jungmanchoo-body-3d`가 공개되어 있는지 먼저 봅니다.

1. 관리자의 컴퓨터에서 로그 그룹을 만듭니다([`aws/README.md`](aws/README.md#고치기)의 "고치기").
2. 서버에 설치하고 체형 서버를 켭니다. 마지막 줄에서 화면이 몇 초 끊깁니다.

   ```bash
   sudo ./install.sh 버킷
   sudo /srv/jungmanchoo/deploy.sh
   sudo docker compose -f /srv/jungmanchoo/compose.yml -f /srv/jungmanchoo/compose.aws.yml up -d --no-deps --wait front
   ```

3. `127.0.0.1:801/measure`에 사진 두 장을 보내 시간과 메모리를 봅니다.
4. 괜찮으면 `BODY_SERVER_URL`을 바꿉니다. 노트북은 며칠 더 켜 둡니다.

### 서버에 설치하기
서버의 파일은 자동으로 바뀌지 않습니다. 합쳐진 코드가 서버의 관리자 권한으로 바로 실행되지 않게 하려는 것입니다. 이 폴더를 고쳤으면 앱 서버로 복사한 뒤 다시 설치합니다.

```bash
sudo ./install.sh        # 설치
sudo ./install.sh check  # 서버의 파일이 이 폴더와 같은지 비교
```

AWS 서버에서는 이것 대신 [`aws/install.sh`](aws/README.md#서버에-설치하기)를 씁니다.

`/etc/jungmanchoo/api.env`에는 `PORT`, `WEB_ORIGIN`, `DATABASE_URL`, `BODY_SERVER_URL`(체형 서버 주소. 끝에 `/`를 붙이면 `api`가 켜지지 않습니다)을, `backup.env`에는 `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`를 적습니다. RDS를 백업할 때는 `backup.env`에 `PGSSLMODE=verify-full`과 `PGSSLROOTCERT=/etc/jungmanchoo/rds.pem`을 더하면 인증서를 확인합니다. 값은 따옴표 없이, `=` 앞뒤에 빈칸 없이 적습니다. `front`가 서버 안의 301 포트로 `web`을, 401 포트로 `api`를, 501 포트로 `clerk`를, 801 포트로 `body-3d`를 열고, `tailscale serve`가 `web`을 `/`로, `api`를 `/api`로, `clerk`를 `/clerk`로 내보냅니다. 옷 사진과 3D 파일은 저장하는 곳을 정할 때까지 임시로 `/srv/jungmanchoo/photos`에 두고, 600 포트의 `photos`가 3D 파일을 압축해 `/photos/`로 내보냅니다. 자동 배포는 `photos`를 켜지 않으니, 처음 설치할 때와 `photos.conf`나 `compose.yml`의 `photos`를 고친 뒤에는 첫 줄을 직접 실행합니다.

```bash
sudo docker compose -f /srv/jungmanchoo/compose.yml up -d --no-deps --force-recreate photos
sudo tailscale serve --bg --https=443 http://127.0.0.1:301
sudo tailscale serve --bg --https=443 --set-path=/api http://127.0.0.1:401
sudo tailscale serve --bg --https=443 --set-path=/clerk http://127.0.0.1:501
sudo tailscale serve --bg --https=443 --set-path=/photos/ http://127.0.0.1:600
```

체형 리포트의 3D 몸은 `/srv/jungmanchoo/photos/3d/bodies`에 GLB와 목록 파일 `models.json`을 함께 둡니다. `api`는 이 폴더를 `/models`로 읽습니다. 파일은 레포에 올리지 않고, 목록을 적는 방법은 [`api/README.md`](../api/README.md)의 "3D 옷 보여 주기"에 있습니다. 처음에는 이 순서로 합니다.

1. 새 `compose.yml`을 설치하기 전에 GLB와 `models.json`을 폴더에 넣고, 컨테이너의 계정도 읽을 수 있게 폴더는 755, 파일은 644로 둡니다.
2. 새 `compose.yml`을 설치하고 `api.env`에 `MODELS_FILE=/models/models.json`을 더합니다. 파일이 없는데 이 값을 적으면 리포트의 3D 몸 요청이 500을 답합니다.
3. `api`를 다시 만듭니다. `api.env`만 고쳐서는 켜져 있는 `api`가 바뀌지 않습니다.

```bash
sudo /srv/jungmanchoo/deploy.sh restart api
```

그다음부터는 파일만 바꾸면 되고 `api`를 다시 켜지 않아도 됩니다. 같은 이름으로 바꾸면 브라우저가 전에 받은 파일을 보여 줄 수 있으니, 몸을 바꿀 때는 새 이름으로 올리고 `bodyUrl`을 고칩니다.

처음 접속할 때는 HTTPS 인증서를 받느라 1분 가까이 걸릴 수 있습니다.

`/etc/jungmanchoo/clerk.env`는 새 `compose.yml`을 설치하기 전에 만듭니다. 뜻은 [`clerk/.env.example`](../clerk/.env.example)에 있습니다.

| 이름 | 값 |
|---|---|
| `PORT` | `4100` |
| `WEB_ORIGIN` | `api.env`와 같은 값 |
| `DATABASE_URL` | 공유 DB의 `clerk` 계정 주소 |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_EXTRA_BODY` | 말하는 AI |
| `EMBED_BASE_URL`, `EMBED_API_KEY`, `EMBED_MODEL` | 뜻으로 옷을 찾는 모델. 옷을 넣을 때와 같아야 합니다 |

`SHOP_API_URL`은 적지 않습니다. `compose.yml`이 `front`를 거치는 주소로 정합니다.

`/etc/jungmanchoo/alert.env`에는 `ALERT_URL=받는 주소`와 `ALERT_TOKEN=비밀 값` 두 줄을 적습니다. 비밀 값은 kjg-t1 서버의 `DEPLOY_REPORT_TOKEN`과 같아야 합니다. `sudo chmod 600`으로 관리자만 읽게 하고, 둘 다 채팅이나 레포에 올리지 않습니다. 이 파일이 없으면 결과만 보내지 않고 배포와 백업은 그대로 되지만, 1분마다 "보내지 못했습니다"가 로그에 쌓이니 설치하기 전에 적습니다. 설치한 뒤에는 `sudo SERVICE_RESULT=test /srv/jungmanchoo/alert.sh deploy`로 시험 삼아 보내 봅니다. "배포" 화면에 `실패 (test)`가 나오고, 1분 뒤 다음 배포 확인이 끝나면 정상으로 돌아옵니다. 서버에 `jq`와 `curl`이 있어야 합니다.

DB 서버에서는 `db/run.sh`로 PostgreSQL(pgvector 포함)을 켜고 `db/roles.sh setup`과 `db/roles.sh add 이름`으로 계정을 만듭니다. 비밀번호는 `/etc/jungmanchoo/db-passwords`에 남습니다.

껄룩이 서버의 계정은 쇼핑몰 표를 만든 뒤 `db/roles.sh clerk`로 만듭니다. `clerk` schema에만 쓰고, 쇼핑몰 표는 `products`만 읽습니다. 여러 번 실행해도 됩니다. 옷은 [`clerk/README.md`](../clerk/README.md)의 순서로 사람이 넣습니다. 그 뒤로 바뀐 상품은 켜져 있는 껄룩이가 1분마다 받아 반영합니다.

### 상품 사진 넣기
`/srv/jungmanchoo/photos`에 JPEG(`이름.jpg`)만 넣으면 됩니다. 앱 서버가 1분 안에 WebP를 만들어 보내고, 새벽 4시에 AVIF로 바꿉니다. 주소는 `.jpg` 그대로이고, 둘 다 못 받는 브라우저에는 JPEG를 보냅니다. 같은 이름으로 바꾸거나 지운 사진도 1분 안에 반영됩니다. 자세한 순서는 [`docs/specs/photo-formats.md`](../docs/specs/photo-formats.md)에 있습니다.

한 번에 많이 넣어서 새벽까지 기다리지 않으려면 AVIF를 바로 만듭니다. 앱 서버에서는 사진 한 장에 6초에서 1분쯤 걸리고, 3시간이 지나면 멈춘 뒤 다음 새벽에 이어서 합니다.

```bash
sudo systemctl start --no-block jungmanchoo-photos@avif
sudo journalctl -u 'jungmanchoo-photos@*' -n 20  # 바꾼 수와 실패한 사진
```

실패한 사진은 전에 나가던 것(WebP나 JPEG)이 계속 나갑니다. 깨진 JPEG는 고치거나 지울 때까지 1분마다 기록에 남습니다.

처음 설치할 때는 변환 도구를 깔고 타이머를 켭니다.

```bash
sudo apt-get install --no-install-recommends libvips-tools libheif-plugin-aomenc
sudo systemctl enable --now jungmanchoo-photos@webp.timer jungmanchoo-photos@avif.timer
```

### 백업 되돌리기
백업은 매일 23시에 앱 서버에 만들고 14일 동안 둡니다. 껄룩이의 옷(`clerk` schema)은 다시 넣을 수 있어서 백업하지 않습니다. 임시 데이터베이스에 먼저 복원해서 확인합니다. DB 서버로 백업 파일을 옮긴 뒤 실행합니다.

```bash
sudo docker exec jungmanchoo-db createdb -U postgres -O team restore_test
sudo docker exec jungmanchoo-db psql -U postgres -d restore_test -c 'CREATE EXTENSION vector'
sudo docker exec -i jungmanchoo-db pg_restore -U api -d restore_test --no-owner --no-acl --exit-on-error < db-날짜.dump
sudo docker exec jungmanchoo-db dropdb -U postgres restore_test  # 확인이 끝나면 지웁니다
```

확인이 끝났고 쓰던 DB를 되돌려야 하면 아래를 실행합니다. 백업한 뒤에 바뀐 값은 사라집니다.

```bash
sudo docker exec -i jungmanchoo-db pg_restore -U api -d jungmanchoo --clean --if-exists --single-transaction --no-owner --no-acl --exit-on-error < db-날짜.dump
sudo db/roles.sh clerk  # 껄룩이가 상품을 읽는 권한을 되살립니다
```

`--single-transaction`이 있어서 중간에 실패하면 DB는 그대로입니다. 복원으로 상품이 바뀌었어도 껄룩이의 옷은 그대로 둡니다. 껄룩이가 1시간 안에 파는 옷을 처음부터 다시 받아 맞춥니다.

백업한 뒤에 만든 표가 있으면 `because other objects depend on it`이라며 멈출 수 있습니다. 오류의 `DETAIL`에 나온 새 표를 지우고 다시 실행합니다. 그 표에 든 값도 사라지니 지우기 전에 확인합니다. 복원한 뒤에는 `api/`에서 `pnpm db:deploy`로 표를 다시 만듭니다.

복원할 때 `-U postgres`를 쓰지 않습니다. 백업에는 팀원이 만든 함수도 들어 있어서, 관리자로 복원하면 그 함수가 관리자 권한으로 실행됩니다.

### 다른 DB(RDS)에 계정 만들기
AWS로 옮길 때 씁니다([`docs/specs/aws.md`](../docs/specs/aws.md)). `PGHOST`를 주면 이 서버의 컨테이너가 아니라 그 DB에 만듭니다. 비밀번호가 명령 기록에 남지 않게 읽어서 넘깁니다.

```bash
read -rs PGPASSWORD   # RDS 관리자의 비밀번호
export PGPASSWORD PGHOST=DB주소 PGUSER=postgres PGSSLMODE=verify-full PGSSLROOTCERT=/etc/jungmanchoo/rds.pem
sudo --preserve-env=PGHOST,PGUSER,PGPASSWORD,PGSSLMODE,PGSSLROOTCERT ./db/roles.sh setup
unset "${!PG@}"   # 남겨 두면 다음 명령도 그 DB에 합니다
```

표를 `api`로 복원한 뒤 `clerk`를 만들고, 껄룩이의 표는 `clerk`로 복원합니다. 관리자로 복원하지 않습니다.

비밀번호는 이 서버의 것과 섞이지 않게 `/etc/jungmanchoo/db-passwords-DB주소`에 따로 적습니다. RDS에서는 파라미터 그룹의 `pg_stat_statements.track_utility`를 꺼야 비밀번호가 든 명령이 그 표에 남지 않습니다.

### DB를 옮긴 뒤 같은지 견주기
두 DB의 `backup` 계정을 `backup.env`와 같은 모양의 파일 둘에 적습니다. 서버를 켜기 전에 실행합니다. 켠 뒤에는 새 로그인 때문에 다르게 나옵니다.

```bash
sudo ./db/compare.sh 옛.env 새.env
```

정의(표, 주인, 권한, 트리거처럼 `pg_dump`가 적는 모든 것)와 표마다 줄 수와 내용을 견줘 다른 것만 알립니다. 손님의 값은 보여 주지 않습니다. RDS의 인증서를 확인하려면 파일에 `PGSSLMODE=verify-full`과 `PGSSLROOTCERT=/etc/jungmanchoo/rds.pem`을 더합니다. 계정의 비밀번호와 설정은 견주지 않습니다.

## 확인
이 폴더를 고치면 Docker를 켜고 여섯 명령이 모두 통과하는지 봅니다.

```bash
bash deploy/deploy.test.sh
bash deploy/db.test.sh
node --test deploy/aws/gate.test.mjs deploy/aws/logs.test.mjs
python3 deploy/aws/photos_test.py
python3 deploy/aws/env_test.py
bash deploy/aws/install.test.sh
```
