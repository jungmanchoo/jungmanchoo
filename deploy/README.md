# 배포 (deploy)

`develop`에 합쳐진 코드를 팀 서버에 올리는 파일입니다. 서버는 Tailscale로만 접속합니다. 이 레포는 공개되어 있으니 서버 주소, 계정 이름, 비밀번호를 여기에 적지 않습니다.

## 배포되는 순서
1. PR이 `develop`에 합쳐지면 GitHub Actions가 `web`과 `api`를 이미지로 만들고, 켜지는지 확인한 뒤 GHCR에 올립니다. 같은 확인을 PR에서도 먼저 합니다. 합친 뒤에 GitHub Actions가 실패하면 합쳐진 PR에 댓글이 달립니다.
2. 앱 서버가 1분마다 새 이미지를 확인해서 바꿔 켭니다. 합친 뒤 10분 안에 반영됩니다.
3. 새 버전이 90초 안에 켜지지 않으면 이전 버전으로 되돌립니다. 그동안 화면이 최대 2분쯤 멈출 수 있습니다.

**표를 바꾸는 PR은 한 가지를 더 합니다.** 자동 배포는 공유 DB의 표를 바꾸지 않습니다. `api/prisma/migrations/`에 파일이 더해진 PR을 합쳤으면 준호에게 알리고, 준호가 바로 공유 DB에 `pnpm db:deploy`를 실행합니다. 순서는 [`api/prisma/README.md`](../api/prisma/README.md)의 "공유 DB에 반영하기"에 있습니다. 빠뜨리면 새 `api`가 옛 표를 읽어 500 오류를 냅니다. `/health`는 정상이라 이전 버전으로 돌아가지도 않습니다.

배포된 화면은 같은 주소의 `/api`로 쇼핑몰 서버를 부릅니다. 이 주소는 이미지를 만들 때 `web/Dockerfile`의 `NEXT_PUBLIC_API_URL`로 정해지고, 앱 서버의 설정으로는 바꿀 수 없습니다. 껄룩이는 아직 연습 규칙이 답합니다(#72).

## 팀원이 할 수 있는 일
- **화면 보기:** 공유받은 앱 서버의 HTTPS 주소를 엽니다.
- **DB 접속:** 공유받은 DB 서버의 5432 포트로 접속합니다. 데이터베이스 이름은 `jungmanchoo`입니다. 모두가 표를 바꿀 권한이 있지만, 표는 [`api/prisma/README.md`](../api/prisma/README.md)의 순서대로 PR로만 바꾸고 연습은 내 컴퓨터의 DB에서 합니다.
- **로그 보기:** 앱 서버에 SSH로 들어가 `tail -f /var/log/jungmanchoo/jungmanchoo-web.log`처럼 봅니다. `web`, `api`, `deploy`, `backup`이 있습니다.

공유 DB에는 가짜 데이터만 넣습니다. large object는 백업되지 않으니 쓰지 않습니다. SSH 계정은 한 사람당 메모리 100MB까지 쓸 수 있어서 VS Code Remote는 켜지지 않습니다.

## 관리자가 하는 일
아래 명령은 앱 서버에서 실행합니다.

| 할 일 | 명령 |
|---|---|
| 배포 상태 보기 | `systemctl list-timers 'jungmanchoo-*'`, `sudo docker ps` |
| 이전 버전으로 돌아가기 | `sudo /srv/jungmanchoo/deploy.sh rollback web` |
| 실패한 버전 다시 시도 | `sudo /srv/jungmanchoo/deploy.sh retry web` |
| `compose.yml`이나 `api.env`를 고친 뒤 반영 | `sudo /srv/jungmanchoo/deploy.sh restart api` |
| 지금 백업하기 | `sudo systemctl start jungmanchoo-backup` |
| 팀원 계정 만들기, 지우기 | `sudo /srv/jungmanchoo/accounts.sh add 이름`, `remove 이름` |

- 배포하는 중에 서버가 꺼지면 그 버전은 실패한 것으로 기록하고 이전 버전을 켭니다. 다시 올리려면 `retry`를 씁니다.
- **앱 서버에서 배포나 백업이 실패해도 알림이 오지 않습니다.** `docker ps`에 `healthy`가 아닌 것이 있거나 `/var/backups/jungmanchoo`의 가장 새 파일이 26시간보다 오래됐으면 로그를 확인합니다.
- `/var/log/jungmanchoo`의 기록은 앱 서버의 다른 계정도 써 넣을 수 있습니다. 정확한 기록은 `sudo journalctl -u jungmanchoo-deploy`로 봅니다.
- 팀원이 나가면 Tailscale 공유를 끊고, 정책에서 빼고, 앱 서버와 DB 서버의 계정을 지웁니다.

### 서버에 설치하기
서버의 파일은 자동으로 바뀌지 않습니다. 합쳐진 코드가 서버의 관리자 권한으로 바로 실행되지 않게 하려는 것입니다. 이 폴더를 고쳤으면 앱 서버로 복사한 뒤 다시 설치합니다.

```bash
sudo ./install.sh        # 설치
sudo ./install.sh check  # 서버의 파일이 이 폴더와 같은지 비교
```

`/etc/jungmanchoo/api.env`에는 `PORT`, `WEB_ORIGIN`, `DATABASE_URL`을, `backup.env`에는 `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`를 적습니다. 값은 따옴표 없이 적습니다. `web`은 서버 안의 300 포트, `api`는 400 포트로 열리고, `tailscale serve`가 `web`을 `/`로, `api`를 `/api`로 내보냅니다. 옷 사진은 저장하는 곳을 정할 때까지 임시로 `/srv/jungmanchoo/photos`에 두고 `/photos/`로 내보냅니다.

```bash
sudo tailscale serve --bg --https=443 http://127.0.0.1:300
sudo tailscale serve --bg --https=443 --set-path=/api http://127.0.0.1:400
sudo tailscale serve --bg --https=443 --set-path=/photos /srv/jungmanchoo/photos
```

처음 접속할 때는 HTTPS 인증서를 받느라 1분 가까이 걸릴 수 있습니다.

DB 서버에서는 `db/run.sh`로 PostgreSQL(pgvector 포함)을 켜고 `db/roles.sh setup`과 `db/roles.sh add 이름`으로 계정을 만듭니다. 비밀번호는 `/etc/jungmanchoo/db-passwords`에 남습니다.

### 백업 되돌리기
백업은 매일 새벽 3시에 앱 서버에 만들고 14일 동안 둡니다. 임시 데이터베이스에 먼저 복원해서 확인합니다. DB 서버로 백업 파일을 옮긴 뒤 실행합니다.

```bash
sudo docker exec jungmanchoo-db createdb -U postgres -O team restore_test
sudo docker exec jungmanchoo-db psql -U postgres -d restore_test -c 'CREATE EXTENSION vector'
sudo docker exec -i jungmanchoo-db pg_restore -U api -d restore_test --no-owner --no-acl --exit-on-error < db-날짜.dump
sudo docker exec jungmanchoo-db dropdb -U postgres restore_test  # 확인이 끝나면 지웁니다
```

복원할 때 `-U postgres`를 쓰지 않습니다. 백업에는 팀원이 만든 함수도 들어 있어서, 관리자로 복원하면 그 함수가 관리자 권한으로 실행됩니다.

## 확인
이 폴더를 고치면 Docker를 켜고 두 명령이 `PASS`로 끝나는지 봅니다.

```bash
bash deploy/deploy.test.sh
bash deploy/db.test.sh
```
