#!/usr/bin/env bash
# DB 서버에서 데이터베이스와 계정을 만듭니다. 비밀번호는 화면에 보이지 않고 파일에만 남습니다.
# PGHOST와 PGPASSWORD(필요하면 PGPORT, PGUSER, PGSSLMODE, PGSSLROOTCERT)를 주면 이 서버의 컨테이너가 아니라 그 DB(RDS)에 만듭니다.
# 사용법: sudo db/roles.sh setup | sudo db/roles.sh clerk | sudo db/roles.sh add 이름... | sudo db/roles.sh remove 이름
set -euo pipefail
umask 077

DB_NAME=${DB_NAME:-jungmanchoo-db}
# 다른 DB의 비밀번호가 이 서버의 것을 덮어쓰지 않게 파일을 나눈다.
PASSWORDS=${PASSWORDS:-/etc/jungmanchoo/db-passwords${PGHOST:+-$PGHOST}}
DB_NETWORK=${DB_NETWORK:-bridge}
remote() { [[ -n ${PGHOST:-} ]]; }

connect() { # 데이터베이스
  if ! remote; then docker exec -i "$DB_NAME" psql -qAtX -v ON_ERROR_STOP=1 -U postgres -d "$1"; return; fi
  local cert=()
  [[ -z ${PGSSLROOTCERT:-} ]] || cert=(-e PGSSLROOTCERT=/root.pem -v "$PGSSLROOTCERT:/root.pem:ro")
  # 값은 적지 않고 이름만 넘겨서 비밀번호가 실행 목록에 보이지 않는다.
  PGUSER=${PGUSER:-postgres} docker run --rm -i --network "$DB_NETWORK" -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGSSLMODE "${cert[@]}" \
    postgres:18 psql -qAtX -v ON_ERROR_STOP=1 -d "$1"
}

# 비밀번호가 든 SQL이 DB 로그에 남지 않게 기록을 끄고 실행한다.
sql() {
  { printf "SET client_min_messages = warning; SET log_statement = 'none'; SET log_min_error_statement = 'panic';\n"; cat; } | connect "$1"
}
# RDS의 관리자는 superuser가 아니라서, 만든 역할의 것을 넘기거나 고치려면 그 역할로 바꿀 수 있어야 한다.
borrow() { ! remote || sql postgres <<< "GRANT \"$1\" TO CURRENT_USER WITH INHERIT TRUE, SET TRUE;"; }
# 묻다가 끊긴 것을 "없는 계정"으로 보면 쓰고 있는 비밀번호를 파일에서 지운다.
exists() {
  local found
  found=$(sql postgres <<< "SELECT count(*) FROM pg_roles WHERE rolname = '$1';") || { echo "계정이 있는지 확인하지 못했습니다: $1" >&2; exit 1; }
  [[ $found == 1 ]]
}

check_name() {
  if [[ ! $1 =~ ^[a-z][a-z0-9-]{1,30}$ || $1 =~ ^(postgres|public|none|team|api|clerk|backup|pg-.*)$ ]]; then
    echo "쓸 수 없는 이름입니다: '$1'" >&2
    exit 2
  fi
}

create_login() { # 이름, 접속 수, 뒤에 붙일 SQL
  if exists "$1"; then echo "이미 있습니다: $1"; return; fi
  local password
  password=$(openssl rand -hex 16)
  # 지난번에 만들다 실패했으면 쓰지 않는 비밀번호가 남아 있다.
  [[ ! -e $PASSWORDS ]] || sed -i "/^$1 /d" "$PASSWORDS"
  printf '%s %s\n' "$1" "$password" >> "$PASSWORDS"
  printf 'BEGIN; CREATE ROLE "%s" LOGIN CONNECTION LIMIT %s PASSWORD '\''%s'\''; %s COMMIT;\n' "$1" "$2" "$password" "$3" | sql jungmanchoo
  echo "만들었습니다: $1"
}

# 모두가 team으로 일하게 해서, 누가 만든 테이블이든 서로 고칠 수 있다.
create_member() { create_login "$1" "${2:-10}" "GRANT team TO \"$1\"; ALTER ROLE \"$1\" SET role = 'team';"; }

# DB가 꺼져 있을 때 "없는 계정"으로 잘못 판단하지 않게 먼저 접속해 본다.
sql postgres <<< 'SELECT 1;' >/dev/null || { echo "DB에 접속할 수 없습니다: ${PGHOST:-$DB_NAME}" >&2; exit 1; }

case ${1:-} in
  setup)
    exists team || sql postgres <<< 'CREATE ROLE team NOLOGIN;'
    borrow team
    # 데이터베이스의 주인은 postgres라서 팀원이 통째로 지울 수 없다.
    [[ $(sql postgres <<< "SELECT count(*) FROM pg_database WHERE datname = 'jungmanchoo';") == 1 ]] || sql postgres <<< 'CREATE DATABASE jungmanchoo;'
    # vector는 관리자만 설치할 수 있어서 미리 넣어 둔다.
    sql jungmanchoo <<'SQL'
REVOKE ALL ON DATABASE jungmanchoo FROM PUBLIC;
GRANT CONNECT, CREATE, TEMPORARY ON DATABASE jungmanchoo TO team;
ALTER SCHEMA public OWNER TO team;
CREATE EXTENSION IF NOT EXISTS vector;
SQL
    # 바꿔 켜는 동안에는 새 api와 옛 api가 접속을 10개씩 쓴다. 표는 새 api를 켜기 전에 바꾼다.
    create_member api 20
    # 팀원이 행 단위 보안을 켜도 백업은 전부 읽는다.
    create_login backup 2 'GRANT pg_read_all_data TO backup; ALTER ROLE backup BYPASSRLS;'
    # 데이터베이스만 지우고 다시 만들면 계정은 이미 있다. 그래서 만들 때가 아니라 매번 준다.
    sql jungmanchoo <<< 'GRANT CONNECT ON DATABASE jungmanchoo TO backup;'
    ;;
  clerk)
    # 껄룩이 서버의 계정. team에 넣지 않고, 자기 schema에만 쓰고 쇼핑몰 표는 products만 읽게 한다.
    [[ $(sql jungmanchoo <<< "SELECT to_regclass('public.products') IS NOT NULL;") == t ]] ||
      { echo "쇼핑몰 표(products)가 없습니다. api/에서 pnpm db:deploy를 먼저 실행하세요." >&2; exit 1; }
    # 바꿔 켜는 동안에는 새 서버와 옛 서버가 접속을 10개씩 쓴다. 평소에는 옷을 넣는 명령과 채점이 나머지를 쓴다.
    create_login clerk 20 ''
    borrow clerk
    [[ $(sql postgres <<< "SELECT pg_has_role('clerk', 'team', 'member');") == f ]] ||
      { echo "clerk 계정이 team에 들어 있어 손님의 표까지 읽을 수 있습니다. 누가 만든 계정인지 확인하고 team에서 뺀 뒤 다시 실행하세요." >&2; exit 1; }
    # 백업을 복원하면 products를 읽는 권한이 사라진다. 다시 실행하면 맞춘다.
    sql jungmanchoo <<'SQL'
BEGIN;
CREATE SCHEMA IF NOT EXISTS clerk;
ALTER SCHEMA clerk OWNER TO clerk;
GRANT CONNECT ON DATABASE jungmanchoo TO clerk;
ALTER ROLE clerk SET search_path = clerk, public;
GRANT SELECT ON public.products TO clerk;
COMMIT;
SQL
    ;;
  add)
    shift
    [[ $# -gt 0 ]] || { echo "이름을 적어 주세요." >&2; exit 2; }
    for name in "$@"; do check_name "$name"; done
    for name in "$@"; do create_member "$name"; done
    ;;
  remove)
    [[ $# -eq 2 ]] || { echo "한 번에 한 명만 지웁니다." >&2; exit 2; }
    check_name "$2"
    exists "$2" || { echo "없는 계정입니다: $2" >&2; exit 1; }
    # 먼저 로그인을 막는다.
    sql postgres >/dev/null <<< "ALTER ROLE \"$2\" NOLOGIN; SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = '$2';"
    borrow "$2"
    # 그 사람 이름으로 된 테이블은 팀에 넘긴다. 다른 데이터베이스에 남은 것이 있어도 계정을 지울 수 없어서 모두 살핀다. rdsadmin은 AWS만 들어간다.
    mapfile -t databases < <(sql postgres <<< "SELECT datname FROM pg_database WHERE datallowconn AND datname <> 'rdsadmin';")
    [[ ${#databases[@]} -gt 0 ]] || { echo "데이터베이스 목록을 읽지 못했습니다. 로그인은 막았습니다: $2" >&2; exit 1; }
    removed=yes
    for db in "${databases[@]}"; do
      sql "$db" <<< "SET lock_timeout = '10s'; REASSIGN OWNED BY \"$2\" TO team; DROP OWNED BY \"$2\";" || removed=no
    done
    if [[ $removed == no ]] || ! sql postgres <<< "DROP ROLE \"$2\";"; then
      echo "로그인은 막았지만 계정을 지우지 못했습니다: $2. 위 오류를 해결하고 다시 실행하세요." >&2
      exit 1
    fi
    sed -i "/^$2 /d" "$PASSWORDS"
    echo "지웠습니다: $2"
    ;;
  *) echo "사용법: $0 setup | $0 clerk | $0 add 이름... | $0 remove 이름" >&2; exit 2 ;;
esac
