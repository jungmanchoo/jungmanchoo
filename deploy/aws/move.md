# 팀 서버를 AWS로 옮기는 순서

준호가 옮기는 날에 위에서부터 따라 하는 문서입니다. 왜 이렇게 하는지는 [`docs/specs/aws.md`](../../docs/specs/aws.md)에, AWS 자원을 만드는 방법은 [`README.md`](README.md)에 있습니다. 주소와 계정은 여기에 적지 않습니다.

- **앱 서버**: 지금 `web`, `api`, `clerk`가 도는 서버. **DB 서버**: 지금 `jungmanchoo-db`가 도는 서버. **새 서버**: AWS의 EC2
- 앱 서버와 DB 서버는 끄거나 다시 켜지 않습니다. DB 서버에는 다른 서비스도 돕니다. 여기 나온 컨테이너와 타이머만 건드립니다.
- **[확인]** 표시가 있는 곳은 되돌리기 어렵거나 팀에 영향이 있습니다. 준호가 하겠다고 말한 뒤에만 실행합니다.

## 1. 미리 준비하고 연습하기
팀은 지금 사이트를 계속 씁니다.

1. **[확인]** [`README.md`](README.md)의 "만들기"로 자원을 만들고 "서버에 설치하기"로 새 서버를 준비합니다. 요금이 나가기 시작합니다.
2. 새 서버를 Tailscale에 넣습니다. 옛 DB와 체형 서버에 이 길로 접속합니다.
3. 아래 "DB 옮기기"를 한 번 연습합니다. 팀이 쓰는 중이라 로그인처럼 그사이 바뀐 표의 내용은 다르게 나옵니다. 정의가 다르다는 줄은 아래의 `body_profiles_range` 말고는 없어야 합니다.
4. 비밀 값을 넣습니다. 지금 앱 서버의 파일에서 아래만 바꿉니다. 쓴 파일은 지웁니다.

   | 파일 | 바꿀 값 |
   |---|---|
   | `api.env` | `DATABASE_URL`(RDS 주소, `api`의 새 비밀번호, 끝에 `?sslmode=verify-full`), `WEB_ORIGIN`(새 주소) |
   | `clerk.env` | `DATABASE_URL`(`clerk`의 새 비밀번호, 끝은 위와 같음), `WEB_ORIGIN`. `IMAGE_ORIGINS`에 옛 주소가 있으면 지웁니다. 새 주소는 비밀번호로 막혀 있어 껄룩이가 받지 못합니다 |
   | `backup.env` | `PGHOST`, `PGPASSWORD`(`backup`의 새 비밀번호). `PGSSLMODE=verify-full`과 `PGSSLROOTCERT=/etc/jungmanchoo/rds.pem`을 더함 |
   | `alert.env` | 그대로. 옮기는 날까지는 넣지 않습니다. 알림이 두 곳에서 갑니다 |

   ```bash
   aws ssm put-parameter --type SecureString --overwrite --name /jungmanchoo/env/api.env --value file://api.env
   sudo /srv/jungmanchoo/aws/env.py jungmanchoo ap-northeast-2   # 새 서버에서. /etc/jungmanchoo에 옮겨 적습니다
   ```

5. 아래 "사진 옮기기"를 하고 새 서버에서 `sudo systemctl enable --now jungmanchoo-small@webp.timer`를 실행합니다. 처음에는 3천 개를 줄이느라 오래 걸립니다.
6. 새 서버에서 `sudo systemctl enable --now jungmanchoo-deploy.timer`로 서비스를 켜고 "확인"을 끝까지 합니다.
7. "값을 가지고 돌아가기"도 DB 서버에서 다른 이름의 데이터베이스로 한 번 연습합니다.

## 2. 옮기는 날
1. 팀에 시간을 알립니다. 그때부터 합치기, 사진 올리기, DB 고치기를 멈춥니다.
2. DB 서버에서 다른 서비스의 상태를 적어 둡니다. 끝난 뒤 같은지 봅니다.

   ```bash
   sudo docker ps --format '{{.Names}} {{.Status}}' > ~/before-move.txt
   ```

3. 새 서버를 멈춥니다.

   ```bash
   sudo systemctl disable --now jungmanchoo-deploy.timer jungmanchoo-backup.timer jungmanchoo-small@webp.timer jungmanchoo-small@avif.timer
   sudo flock /srv/jungmanchoo/state/lock true   # 하던 배포가 끝날 때까지 기다립니다
   sudo docker ps -q --filter name=jungmanchoo- | xargs -r sudo docker stop
   ```

4. **[확인]** 앱 서버의 서비스를 멈춥니다. 여기부터 팀 사이트가 닫힙니다.

   ```bash
   sudo systemctl disable --now jungmanchoo-deploy.timer jungmanchoo-backup.timer
   sudo flock /srv/jungmanchoo/state/lock true
   sudo docker ps --format '{{.Names}}' | grep -E '^jungmanchoo-(web|api|clerk)-[ab]-1$' | tee ~/stopped.txt | xargs sudo docker stop
   sudo tailscale serve status   # 떼껄룩의 네 주소만 있는지 보고, 다른 것이 있으면 아래 대신 하나씩 끕니다
   sudo tailscale serve --https=443 off
   ```

5. **[확인]** 옛 DB에 `backup`과 관리자만 들어오게 합니다. 정의와 값은 바꾸지 않습니다.

   ```bash
   db() { sudo docker exec -i jungmanchoo-db psql -U postgres -v ON_ERROR_STOP=1 -Atq "$@"; }
   db -c "SELECT rolname FROM pg_roles WHERE rolcanlogin AND NOT rolsuper AND rolname <> 'backup'" > ~/logins.txt
   while read -r name; do echo "ALTER ROLE \"$name\" NOLOGIN;"; done < ~/logins.txt | db
   db -c "SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity WHERE datname = 'jungmanchoo' AND pid <> pg_backend_pid()"
   ```

6. "DB 옮기기"를 처음부터 다시 합니다. 연습 때 만든 데이터베이스는 지웁니다. 견준 결과에 `body_profiles_range`의 괄호 말고 다른 것이 나오면 멈추고 "그대로 돌아가기"를 합니다.
7. "사진 옮기기"를 다시 하고 새 서버에서 `sudo systemctl start jungmanchoo-small@webp.service`를 한 번 실행합니다.
8. 새 서버의 서비스만 켭니다.

   ```bash
   sudo /srv/jungmanchoo/deploy.sh
   ```

9. "확인"의 1~7번을 합니다. 마지막에 시험 회원으로 주문을 하나 넣고 취소합니다. 이때부터 새 DB에만 있는 값이 생깁니다.
10. **[확인]** 준호가 갈지 정합니다. 가지 않으면 "그대로 돌아가기"를 합니다. 9번의 시험 주문만 사라집니다.
11. 가기로 했으면 `alert.env`를 넣고 새 서버의 타이머 넷을 켭니다. 팀에 새 주소와 비밀번호를 알립니다. 모두 다시 로그인해야 합니다.

    ```bash
    sudo systemctl enable --now jungmanchoo-deploy.timer jungmanchoo-backup.timer jungmanchoo-small@webp.timer jungmanchoo-small@avif.timer
    ```

12. 2번의 상태와 견줘 DB 서버의 다른 서비스가 그대로인지 봅니다.

## DB 옮기기
DB 서버에서 뜹니다. 관리자로 떠야 두 서비스의 표가 모두 들어갑니다.

```bash
sudo docker exec jungmanchoo-db pg_dump -U postgres -Fc --no-large-objects --exclude-extension=vector jungmanchoo > move.dump
sha256sum move.dump
```

손님의 값이 든 파일입니다. Tailscale로 새 서버의 `/root/move/`에만 옮기고(`tailscale file cp move.dump 새-서버:`, 새 서버에서 `sudo tailscale file get /root/move`), 다 끝나면 양쪽에서 지웁니다. 새 서버에서 `sudo -i`로 들어가 이어서 합니다. 레포의 `deploy/` 폴더에서 실행합니다.

```bash
sha256sum /root/move/move.dump   # 위와 같아야 합니다
export PGHOST=RDS-주소 PGUSER=postgres PGSSLMODE=verify-full PGSSLROOTCERT=/etc/jungmanchoo/rds.pem
read -rs PGPASSWORD; export PGPASSWORD   # RDS 관리자의 비밀번호
pg() { docker run --rm -i --log-driver none -e PGHOST -e PGUSER -e PGPASSWORD -e PGSSLMODE -e PGSSLROOTCERT=/rds.pem -v "$PGSSLROOTCERT:/rds.pem:ro" postgres:18 "$@"; }
restore() { # 계정이자 schema: public은 api로, clerk는 clerk로
  PGUSER=$1 PGPASSWORD=$(awk -v n="$1" '$1 == n {print $2}' "/etc/jungmanchoo/db-passwords-$PGHOST") \
    pg pg_restore -d jungmanchoo -n "$2" --no-owner --no-acl --exit-on-error < /root/move/move.dump
}

# 두 번째부터: 연습 때 만든 것을 지웁니다. PGHOST가 RDS인지 먼저 봅니다.
echo "$PGHOST"; pg psql -d postgres -c 'DROP DATABASE IF EXISTS jungmanchoo WITH (FORCE)'

./db/roles.sh setup
restore api public
./db/roles.sh clerk
restore clerk clerk
./db/roles.sh add 팀원...        # 처음 한 번만
unset "${!PG@}"
```

관리자로 복원하지 않습니다. 백업에 든 함수가 관리자 권한으로 실행됩니다.

이어서 서비스를 켜기 전에 견줍니다. `old.env`에는 옛 DB의, `new.env`에는 RDS의 `backup` 계정을 적습니다. 모양은 `backup.env`와 같습니다.

```bash
./db/compare.sh /root/move/old.env /root/move/new.env
```

`body_profiles_range`의 `CHECK`는 한 줄씩 다르게 나옵니다. PostgreSQL이 다시 적으면서 겹친 괄호를 풀기 때문이고, 조건과 숫자가 같으면 괜찮습니다.

팀원이 `public`과 `clerk` 말고 다른 schema를 만들었거나 권한을 따로 주었으면 여기서 다르다고 나옵니다. 옮길지 준호가 정합니다.

견준 다음에 상품 사진의 주소에서 서버 이름을 뺍니다. 옛 서버의 주소가 적혀 있어 그대로 두면 새 사이트에서 사진이 나오지 않습니다. `/photos/`로 시작하면 옛 서버에서도 열리므로, 돌아갈 때 되돌리지 않습니다. 새 DB에서만 하고, `new.env`의 `PGUSER`와 `PGPASSWORD`를 `api`의 것으로 바꾼 파일(`api-new.env`)로 접속합니다.

```bash
docker run --rm -i --log-driver none --env-file /root/move/api-new.env -v /etc/jungmanchoo/rds.pem:/etc/jungmanchoo/rds.pem:ro postgres:18 psql -v ON_ERROR_STOP=1 <<'SQL'
UPDATE product_images SET url = regexp_replace(url, '^https?://[^/]+/photos/', '/photos/') WHERE url ~ '^https?://[^/]+/photos/';
SELECT count(*) FROM product_images WHERE url LIKE 'http%';   -- 0이어야 합니다
SQL
```

## 사진 옮기기
앱 서버의 `/srv/jungmanchoo/photos`를 준호의 컴퓨터로 받아 S3에 올립니다. 앱 서버에는 AWS의 열쇠를 두지 않습니다. 서버가 줄여 둔 파일은 새 서버가 다시 만들므로 뺍니다.

```bash
rsync -a --delete --exclude '*.jpg.webp' --exclude '*.jpg.avif' --exclude '.converting*' 앱-서버:/srv/jungmanchoo/photos/ photos/
aws s3 sync photos/ s3://버킷/original/photos/ --delete
find photos -type f -printf '%s\n' | awk '{n += $1} END {print NR, n}'
aws s3 ls --recursive --summarize s3://버킷/original/photos/ | tail -2   # 개수와 크기가 위와 같아야 합니다
```

## 확인
| 번호 | 확인 | 기대값 |
|---|---|---|
| 1 | 비밀번호 없이 `/`, `/api/products`, `/clerk/health`, `/photos/`의 사진과 3D 파일 | 모두 401 |
| 2 | 비밀번호를 넣고 같은 주소. 화면은 브라우저의 네트워크 탭까지 | 200. 3D 파일에 `Content-Encoding: gzip`. CSS, JS, 사진에 실패한 것이 없음 |
| 3 | 휴대폰 데이터로 새 서버의 IP에 80 포트로 접속 | 답이 없음 |
| 4 | 로그인, 상품, 장바구니, 3D로 입어 보기 | 앱 서버에서와 같음 |
| 5 | 껄룩이에게 묻기 | 답이 나눠서 나옴. 한꺼번에 나오면 어딘가에서 모으는 것 |
| 6 | 사진 두 장으로 재기. 두 사람이 동시에도 | 60초 안에 결과 |
| 7 | `sudo docker ps` | 모두 `healthy` |
| 8 | 서비스마다 작은 PR을 하나씩 합치기 | 10분 안에 반영 |
| 9 | `sudo systemctl start jungmanchoo-backup.service` | `/var/backups/jungmanchoo`에 새 파일. 다른 데이터베이스에 복원됨 |
| 10 | 팀원 계정으로 DB 열기, 옷 사진과 3D 파일 올리기 | 됨. 문서 이름 없이 접속하기와 파일 지우기는 거절 |
| 11 | 로그에서 시험 회원의 이메일과 치수 찾기 | 없음 |

## 그대로 돌아가기
새 DB에 지킬 값이 없을 때 합니다. 새 서버를 "옮기는 날" 3번처럼 멈춘 다음 합니다.

```bash
# DB 서버
while read -r name; do echo "ALTER ROLE \"$name\" LOGIN;"; done < ~/logins.txt | sudo docker exec -i jungmanchoo-db psql -U postgres -v ON_ERROR_STOP=1 -q
# 앱 서버
xargs sudo docker start < ~/stopped.txt
sudo systemctl enable --now jungmanchoo-deploy.timer jungmanchoo-backup.timer
```

`tailscale serve`의 네 줄은 [`deploy/README.md`](../README.md)의 "서버에 설치하기"에 있습니다. `photos`의 컨테이너는 끄지 않았으므로 다시 켜지 않아도 됩니다.

## 값을 가지고 돌아가기
옮긴 뒤 2주 안에, 새 DB에 쌓인 값을 옛 서버로 가져와야 할 때 합니다. **[확인]**

1. 새 서버를 멈춥니다.
2. 새 서버에서 `backup` 계정으로 모든 schema를 떠서 DB 서버로 옮깁니다. 매일 만드는 백업에는 껄룩이의 옷이 없어 쓰지 않습니다.

   ```bash
   sudo docker run --rm --log-driver none --env-file /etc/jungmanchoo/backup.env -v /etc/jungmanchoo/rds.pem:/etc/jungmanchoo/rds.pem:ro postgres:18 pg_dump -Fc --no-large-objects --exclude-extension=vector > back.dump
   ```

3. DB 서버에서 옛 데이터베이스는 이름만 바꿔 두고, 같은 이름으로 새로 만들어 복원합니다. 계정과 비밀번호는 옛것 그대로입니다.

   ```bash
   # "그대로 돌아가기"의 DB 서버 명령으로 로그인을 먼저 엽니다
   sudo docker exec jungmanchoo-db psql -U postgres -c 'ALTER DATABASE jungmanchoo RENAME TO jungmanchoo_before_aws'
   sudo ./db/roles.sh setup
   sudo docker exec -i jungmanchoo-db pg_restore -U api -d jungmanchoo -n public --no-owner --no-acl --exit-on-error < back.dump
   sudo ./db/roles.sh clerk
   sudo docker exec -i jungmanchoo-db pg_restore -U clerk -d jungmanchoo -n clerk --no-owner --no-acl --exit-on-error < back.dump
   ```

4. 새로 올린 사진이 있으면 S3의 `original/photos/`를 앱 서버로 내려받습니다.
5. "그대로 돌아가기"의 앱 서버 명령을 합니다. AWS에 있는 동안 표가 바뀌었으면 옛 이미지가 새 표를 읽지 못할 수 있으므로, `docker start` 대신 `sudo /srv/jungmanchoo/deploy.sh`를 실행해 지금 이미지를 받습니다.

## 2주 뒤에 치우기
**[확인]** 하나씩 묻고 합니다. 지운 것은 돌아오지 않습니다. 서버는 그대로 둡니다.

1. 옛 DB를 마지막으로 한 번 떠서 준호가 보관합니다.
2. 앱 서버: 떼껄룩의 컨테이너, 타이머, `/srv/jungmanchoo`, `/etc/jungmanchoo`
3. DB 서버: 컨테이너 `jungmanchoo-db`와 같은 이름의 볼륨. 다른 컨테이너와 볼륨은 건드리지 않습니다.
4. `/root/move`, `move.dump`, 준호의 컴퓨터에 받아 둔 `photos`
5. "옮기는 날" 2번의 상태와 다시 견줍니다.
