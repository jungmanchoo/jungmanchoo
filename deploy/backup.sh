#!/usr/bin/env bash
# DB를 파일로 백업하고 14일이 지난 백업을 지웁니다. 사용법: backup.sh
set -euo pipefail
umask 077

BACKUP_DIR=${BACKUP_DIR:-/var/backups/jungmanchoo}
# PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD를 적은 파일
BACKUP_ENV=${BACKUP_ENV:-/etc/jungmanchoo/backup.env}
BACKUP_NETWORK=${BACKUP_NETWORK:-bridge}

for key in PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD; do
  grep -qE "^$key=.+" "$BACKUP_ENV" || { echo "$BACKUP_ENV에 $key 값이 없습니다." >&2; exit 1; }
done

# RDS의 인증서를 확인하려면 컨테이너에도 그 파일이 있어야 한다. --mount는 파일이 없으면 빈 폴더를 만들지 않고 실패한다.
cert=$(sed -n 's/^PGSSLROOTCERT=//p' "$BACKUP_ENV")
mount=()
[[ -z $cert ]] || mount=(--mount "type=bind,src=$cert,dst=$cert,readonly")

# 서버와 버전이 같은 도구를 쓰려고 postgres 이미지로 실행한다. 로그를 끄지 않으면 Docker가 백업 내용을 한 벌 더 저장한다.
postgres() {
  docker run --rm -i --log-driver none --memory 200m --user 10001:10001 --network "$BACKUP_NETWORK" --env-file "$BACKUP_ENV" "${mount[@]}" postgres:18 "$@"
}

file="$BACKUP_DIR/db-$(date -u +%FT%H%M).dump"
exec 9> "$BACKUP_DIR/.lock"
flock -n 9 || { echo "다른 백업이 끝나지 않았습니다." >&2; exit 1; }
trap 'rm -f "$file.tmp"' EXIT
# large object는 백업 계정이 읽을 수 없어서, 하나만 있어도 전체가 실패한다. 쓰지 않기로 하고 뺀다.
# vector는 관리자만 설치할 수 있어서, 팀 계정으로 복원할 수 있게 뺀다.
# clerk schema의 함수는 복원할 때 team 권한으로 실행되어 손님의 표를 열 수 있다. 옷은 다시 넣으면 되므로 뺀다.
postgres pg_dump -Fc --no-large-objects --exclude-extension=vector --exclude-schema=clerk --lock-wait-timeout=10min > "$file.tmp"
# 목록만 읽으면 뒤가 잘린 파일도 통과하므로 끝까지 읽어 본다.
postgres pg_restore -f /dev/null < "$file.tmp"
mv "$file.tmp" "$file"
# 새 백업이 확인된 뒤에만 오래된 것을 지운다.
find "$BACKUP_DIR" -maxdepth 1 -name 'db-*.dump' -mtime +14 -delete
echo "백업했습니다: $file ($(stat -c %s "$file")바이트)"
