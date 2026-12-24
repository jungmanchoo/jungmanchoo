#!/usr/bin/env bash
# 임시 PostgreSQL을 켜서 계정 권한과 백업을 시험합니다. 사용법: bash deploy/db.test.sh
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")"
work=$(mktemp -d)
export DB_NAME=jungmanchoo-db-test DB_PORT=55432 DB_ENV=$work/db.env PASSWORDS=$work/passwords
export BACKUP_DIR=$work/backups BACKUP_ENV=$work/backup.env
trap 'docker rm -fv "$DB_NAME" >/dev/null 2>&1; docker volume rm "$DB_NAME" >/dev/null 2>&1; rm -rf "$work"' EXIT
failures=0

pass() { if [[ $2 == "$3" ]]; then echo "PASS $1"; else echo "FAIL $1: '$2', 기대한 값 '$3'"; failures=$((failures + 1)); fi; }
# 다른 컨테이너에서 접속해서, 서버 밖에서 오는 연결처럼 비밀번호를 확인하게 한다.
as() { # 이름, 비밀번호, SQL
  docker run --rm -e PGPASSWORD="$2" postgres:18 psql -qAtX -v ON_ERROR_STOP=1 -h "$host" -U "$1" -d jungmanchoo -c "$3" 2>&1
}
password() { awk -v n="$1" '$1 == n {print $2}' "$PASSWORDS"; }
refused() { if as "$@" >/dev/null; then echo allowed; else echo refused; fi; }

./db/run.sh
./db/roles.sh setup
./db/roles.sh add mina jun-ho
./db/roles.sh setup >/dev/null
host=$(docker container inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$DB_NAME")
mina=$(password mina) junho=$(password jun-ho)

as mina "$mina" 'CREATE TABLE coats (id int); INSERT INTO coats SELECT generate_series(1, 7);'
pass "다른 팀원이 만든 테이블을 고침" "$(as jun-ho "$junho" 'ALTER TABLE coats ADD COLUMN color text; SELECT count(*) FROM coats;')" 7
pass "api도 같은 테이블을 읽음" "$(as api "$(password api)" 'SELECT count(*) FROM coats;')" 7
pass "틀린 비밀번호를 거절함" "$(refused mina wrong 'SELECT 1')" refused
pass "데이터베이스를 지우지 못함" "$(docker run --rm -e PGPASSWORD="$mina" postgres:18 psql -qAtX -h "$host" -U mina -d jungmanchoo -c 'DROP DATABASE jungmanchoo' 2>&1 | grep -c 'must be owner')" 1
pass "관리자 권한이 없음" "$(as mina "$mina" "SELECT count(*) FROM pg_roles WHERE rolsuper AND rolname <> 'postgres'")" 0
pass "백업 계정은 쓰지 못함" "$(refused backup "$(password backup)" 'DELETE FROM coats')" refused
pass "비밀번호가 로그에 없음" "$(docker logs "$DB_NAME" 2>&1 | grep -cE "$mina|$junho|PASSWORD '" || true)" 0
pass "누가 테이블을 바꿨는지 남음" "$(docker logs "$DB_NAME" 2>&1 | grep -c 'jun-ho@jungmanchoo LOG:  statement: ALTER TABLE coats')" 1
pass "이상한 이름을 거절함" "$(./db/roles.sh add 'x"; DROP ROLE team; --' >/dev/null 2>&1; echo $?)" 2

mkdir "$BACKUP_DIR"
printf 'PGHOST=%s\nPGPORT=5432\nPGDATABASE=jungmanchoo\nPGUSER=backup\nPGPASSWORD=wrong\n' "$host" > "$BACKUP_ENV"
touch -d '15 days ago' "$BACKUP_DIR/db-old.dump"
touch -d '13 days ago' "$BACKUP_DIR/db-recent.dump"
pass "백업이 실패하면 오래된 백업을 남김" "$(./backup.sh >/dev/null 2>&1; echo "$?-$(find "$BACKUP_DIR" -type f | wc -l)")" 1-2
sed -i "s/^PGPASSWORD=.*/PGPASSWORD=$(password backup)/" "$BACKUP_ENV"
./backup.sh
pass "백업이 되면 14일 지난 것만 지움" "$(find "$BACKUP_DIR" -type f -printf '%f\n' | sort | tr '\n' ' ')" "db-$(date -u +%F).dump db-recent.dump "
docker exec "$DB_NAME" createdb -U postgres restore_test
docker exec -i "$DB_NAME" pg_restore -U postgres -d restore_test --exit-on-error < "$BACKUP_DIR/db-$(date -u +%F).dump"
pass "복원한 줄 수가 같음" "$(docker exec "$DB_NAME" psql -qAtX -U postgres -d restore_test -c 'SELECT count(*) FROM coats')" 7

./db/roles.sh remove mina
pass "지운 계정은 접속하지 못함" "$(refused mina "$mina" 'SELECT 1')" refused
pass "지운 사람이 만든 테이블은 남음" "$(as jun-ho "$junho" 'SELECT count(*) FROM coats')" 7

if [[ $failures -gt 0 ]]; then echo "FAIL ${failures}개"; exit 1; fi
echo "PASS DB와 백업"
