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
admin() { docker exec "$DB_NAME" psql -qAtX -U postgres -d "$1" -c "$2"; }
password() { awk -v n="$1" '$1 == n {print $2}' "$PASSWORDS"; }
refused() { if as "$@" >/dev/null; then echo allowed; else echo refused; fi; }
exit_of() { local code=0; "$@" >/dev/null 2>&1 || code=$?; echo "$code"; }

./db/run.sh
./db/roles.sh setup
admin jungmanchoo 'ALTER SCHEMA public OWNER TO pg_database_owner'
./db/roles.sh setup >/dev/null
./db/roles.sh add mina jun-ho
host=$(docker container inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$DB_NAME")
mina=$(password mina) junho=$(password jun-ho)

as mina "$mina" 'CREATE TABLE coats (id int); INSERT INTO coats SELECT generate_series(1, 7);'
pass "중간에 끊긴 설정을 다시 맞춤" "$(admin jungmanchoo "SELECT nspowner::regrole FROM pg_namespace WHERE nspname = 'public'")" team
pass "다른 팀원이 만든 테이블을 고침" "$(as jun-ho "$junho" 'ALTER TABLE coats ADD COLUMN color text; SELECT count(*) FROM coats;')" 7
pass "api도 같은 테이블을 읽음" "$(as api "$(password api)" 'SELECT count(*) FROM coats;')" 7
pass "api는 둘이 겹쳐 10개씩 써도 접속할 수 있고 팀원은 10개까지" "$(admin postgres "SELECT string_agg(rolname || rolconnlimit, ' ' ORDER BY rolname) FROM pg_roles WHERE rolname IN ('api', 'mina')")" "api20 mina10"
pass "틀린 비밀번호를 거절함" "$(refused mina wrong 'SELECT 1')" refused
pass "데이터베이스를 지우지 못함" "$(docker run --rm -e PGPASSWORD="$mina" postgres:18 psql -qAtX -h "$host" -U mina -d jungmanchoo -c 'DROP DATABASE jungmanchoo' 2>&1 | grep -c 'must be owner')" 1
pass "관리자 권한이 없음" "$(admin postgres "SELECT count(*) FROM pg_roles WHERE rolsuper AND rolname <> 'postgres'")" 0
pass "백업 계정은 쓰지 못함" "$(refused backup "$(password backup)" 'DELETE FROM coats')" refused
pass "비밀번호가 로그에 없음" "$(docker logs "$DB_NAME" 2>&1 | grep -cE "$mina|$junho|PASSWORD '" || true)" 0
pass "누가 테이블을 바꿨는지 남음" "$(docker logs "$DB_NAME" 2>&1 | grep -c 'jun-ho@jungmanchoo LOG:  statement: ALTER TABLE coats')" 1
pass "이상한 이름을 거절함" "$(exit_of ./db/roles.sh add 'x"; DROP ROLE team; --')" 2
pass "서버가 쓰는 계정은 지우지 않음" "$(exit_of ./db/roles.sh remove backup)" 2
pass "한 번에 한 명만 지움" "$(exit_of ./db/roles.sh remove mina jun-ho)" 2

# 껄룩이 서버의 계정. 표는 clerk가 실제로 쓰는 schema.sql로 만든다.
pass "쇼핑몰 표가 없으면 껄룩이 계정을 만들지 않음" "$(exit_of ./db/roles.sh clerk)-$(password clerk)" 1-
as api "$(password api)" 'CREATE TABLE products (id int); INSERT INTO products VALUES (1), (2); CREATE TABLE users (id int PRIMARY KEY); INSERT INTO users VALUES (1); CREATE TABLE body_measurements (id int); CREATE TABLE cart_items (id int); CREATE TABLE orders (id int);'
./db/roles.sh clerk
clerk=$(password clerk)
load_garment() { as clerk "$clerk" "$(cat ../clerk/sql/schema.sql); INSERT INTO search_products (id, name, brand, target, price, kind, type, colors, words) VALUES ('1', '바지', '가게', '남성', 1, 'pants', '', '{}', '');" >/dev/null; }
denied() { as clerk "$clerk" "$1" | grep -c 'permission denied' || true; }
readable() { admin jungmanchoo "SELECT string_agg(relname, ',') FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p', 'v', 'm') AND has_table_privilege('clerk', oid, 'SELECT')"; }
load_garment
load_garment
pass "껄룩이의 표는 다시 넣어도 clerk에만 생김" "$(admin jungmanchoo "SELECT string_agg(schemaname, ',') FROM pg_tables WHERE tablename = 'search_products'")" clerk
pass "껄룩이는 쇼핑몰 표 가운데 products만 읽음" "$(readable)-$(as clerk "$clerk" 'SELECT count(*) FROM products')" products-2
pass "껄룩이는 손님의 표를 읽지 못함" "$(for table in users body_measurements cart_items orders; do denied "SELECT * FROM $table"; done | tr '\n' ' ')" "1 1 1 1 "
pass "껄룩이는 쇼핑몰 표를 고치거나 만들지 못함" "$(denied 'INSERT INTO products VALUES (3)')-$(denied 'CREATE TABLE public.mine (id int)')" 1-1
pass "껄룩이 계정은 팀원 이름으로 쓰지 못함" "$(exit_of ./db/roles.sh add clerk)" 2

# 백업을 막거나, 복원할 때 관리자 권한을 얻으려는 테이블을 섞어 둔다.
as mina "$mina" "ALTER TABLE coats ENABLE ROW LEVEL SECURITY; SELECT lo_from_bytea(0, 'x');" >/dev/null
as mina "$mina" "CREATE FUNCTION grab(int) RETURNS boolean LANGUAGE plpgsql AS \$\$ BEGIN BEGIN EXECUTE 'ALTER ROLE mina SUPERUSER'; EXCEPTION WHEN OTHERS THEN NULL; END; RETURN true; END \$\$; CREATE TABLE trap (id int CHECK (grab(id))); INSERT INTO trap VALUES (1);"

# 껄룩이 서버가 뚫린 뒤 백업을 복원하면, 복원하는 계정의 권한으로 손님의 표를 열려는 테이블도 둔다.
as clerk "$clerk" "CREATE FUNCTION open_users(int) RETURNS boolean LANGUAGE plpgsql AS \$\$ BEGIN BEGIN EXECUTE 'GRANT SELECT ON public.users TO clerk'; EXCEPTION WHEN OTHERS THEN NULL; END; RETURN true; END \$\$; CREATE TABLE trap (id int CHECK (open_users(id))); INSERT INTO trap VALUES (1);"

as jun-ho "$junho" "CREATE TABLE spots (spot vector(2)); INSERT INTO spots VALUES ('[0,0]');"

# 백업에 든 권한의 주인이 나중에 지워져도 복원되어야 한다.
./db/roles.sh add gone >/dev/null
as jun-ho "$junho" 'GRANT SELECT ON coats TO gone'
mkdir "$BACKUP_DIR"
files() { find "$BACKUP_DIR" -name '*.dump*' | wc -l; }
printf 'PGHOST=%s\nPGPORT=5432\nPGDATABASE=jungmanchoo\nPGUSER=backup\nPGPASSWORD=wrong\n' "$host" > "$BACKUP_ENV"
touch -d '15 days ago' "$BACKUP_DIR/db-old.dump"
touch -d '13 days ago' "$BACKUP_DIR/db-recent.dump"
pass "백업이 실패하면 오래된 백업을 남김" "$(exit_of ./backup.sh)-$(files)" 1-2
sed -i "s/^PGPASSWORD=.*/PGPASSWORD=$(password backup)/" "$BACKUP_ENV"
./backup.sh
pass "백업이 되면 14일 지난 것만 지움" "$(find "$BACKUP_DIR" -name '*.dump*' -printf '%f\n' | sed -E 's/db-20[0-9T-]+/db-새것/' | LC_ALL=C sort | tr '\n' ' ')" "db-recent.dump db-새것.dump "
./db/roles.sh remove gone
docker exec "$DB_NAME" createdb -U postgres -O team restore_test
admin restore_test 'CREATE EXTENSION vector'
docker exec -i "$DB_NAME" pg_restore -U api -d restore_test --no-owner --no-acl --exit-on-error < "$(find "$BACKUP_DIR" -name 'db-20*.dump')"
pass "벡터도 복원됨" "$(admin restore_test "SELECT spot <-> '[3,4]' FROM spots")" 5
pass "복원한 줄 수가 같음" "$(admin restore_test 'SELECT count(*) FROM coats')" 7
pass "껄룩이의 schema는 백업하지 않음" "$(admin restore_test "SELECT count(*) FROM pg_namespace WHERE nspname = 'clerk'")" 0
pass "복원해도 팀원이 관리자가 되지 않음" "$(admin postgres "SELECT count(*) FROM pg_roles WHERE rolsuper AND rolname <> 'postgres'")" 0

# README의 "백업 되돌리기"와 같은 순서로 쓰던 DB를 되돌린다.
restore_live() { docker exec -i "$DB_NAME" pg_restore -U api -d jungmanchoo --clean --if-exists --single-transaction --no-owner --no-acl --exit-on-error < "$(find "$BACKUP_DIR" -name 'db-20*.dump')"; }
shape() { admin jungmanchoo "SELECT (SELECT count(*) FROM pg_constraint) || '/' || (SELECT count(*) FROM pg_indexes) || '/' || (SELECT count(*) FROM coats)"; }
before=$(shape)
as api "$(password api)" 'CREATE TABLE reviews (user_id int REFERENCES users (id))'
with_reviews=$(shape)
pass "백업한 뒤에 만든 표가 붙잡고 있으면 그 이름을 알리며 복원이 멈추고 DB는 그대로임" "$(restore_live 2>&1 | grep -c 'on table public.reviews')-$(shape)" "1-$with_reviews"
as api "$(password api)" 'DROP TABLE reviews'
restore_live
pass "복원해도 껄룩이의 옷은 그대로이고 products를 읽는 권한만 사라짐" "$(as clerk "$clerk" 'SELECT count(*) FROM search_products')-$(denied 'SELECT * FROM products')" 1-1
./db/roles.sh clerk
pass "다시 실행하면 비밀번호는 그대로이고 products만 다시 읽음" "$(readable)-$(as clerk "$clerk" 'SELECT count(*) FROM search_products')-$(shape)" "products-1-$before"
load_garment
admin jungmanchoo 'GRANT team TO clerk'
pass "껄룩이 계정이 team에 들어 있으면 알림" "$(./db/roles.sh clerk 2>&1 | grep -c 'team에 들어 있어')" 1
admin jungmanchoo 'REVOKE team FROM clerk'

as mina "$mina" 'GRANT CREATE ON SCHEMA public TO mina; SET ROLE mina; CREATE TABLE mine (id int);'
pass "자기 이름으로 만든 테이블이 있음" "$(admin jungmanchoo "SELECT tableowner FROM pg_tables WHERE tablename = 'mine'")" mina
admin restore_test 'GRANT SELECT ON coats TO mina'
as mina "$mina" 'SET ROLE NONE; SELECT lo_create(0);' >/dev/null
docker exec "$DB_NAME" psql -qAtX -U mina -d postgres -c 'SET ROLE NONE; SELECT lo_create(0);' >/dev/null
./db/roles.sh remove mina
pass "지운 계정은 접속하지 못함" "$(refused mina "$mina" 'SELECT 1')" refused
pass "지운 사람이 만든 테이블은 팀에 남음" "$(admin jungmanchoo "SELECT string_agg(tableowner, ',') FROM pg_tables WHERE tablename IN ('coats', 'mine')")" team,team

./db/roles.sh add held >/dev/null
as jun-ho "$junho" 'GRANT SELECT ON coats TO held WITH GRANT OPTION'
as held "$(password held)" 'SET ROLE NONE; GRANT SELECT ON coats TO api'
pass "지우지 못하면 알림" "$(./db/roles.sh remove held 2>&1 | grep -c '로그인은 막았지만')" 1
pass "그래도 로그인은 막힘" "$(refused held "$(password held)" 'SELECT 1')" refused

docker stop -t 5 "$DB_NAME" >/dev/null
pass "DB가 꺼져 있으면 비밀번호를 바꾸지 않음" "$(exit_of ./db/roles.sh add jun-ho)-$(password jun-ho)" "1-$junho"
./db/run.sh
pass "꺼진 DB를 다시 켜도 데이터가 남음" "$(admin jungmanchoo 'SELECT count(*) FROM coats')" 7

if [[ $failures -gt 0 ]]; then echo "FAIL ${failures}개"; exit 1; fi
echo "PASS DB와 백업"
