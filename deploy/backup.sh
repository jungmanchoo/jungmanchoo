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

# 서버와 버전이 같은 도구를 쓰려고 postgres 이미지로 실행한다.
postgres() {
  docker run --rm -i --memory 200m --user 10001:10001 --network "$BACKUP_NETWORK" --env-file "$BACKUP_ENV" postgres:18 "$@"
}

file="$BACKUP_DIR/db-$(date -u +%F).dump"
trap 'rm -f "$file.tmp"' EXIT
postgres pg_dump -Fc > "$file.tmp"
postgres pg_restore --list < "$file.tmp" > /dev/null
mv "$file.tmp" "$file"
# 새 백업이 확인된 뒤에만 오래된 것을 지운다.
find "$BACKUP_DIR" -maxdepth 1 -name 'db-*.dump' -mtime +14 -delete
echo "백업했습니다: $file ($(stat -c %s "$file")바이트)"
