#!/usr/bin/env bash
# DB 서버에서 데이터베이스와 계정을 만듭니다. 비밀번호는 화면에 보이지 않고 파일에만 남습니다.
# 사용법: sudo db/roles.sh setup | sudo db/roles.sh add 이름... | sudo db/roles.sh remove 이름
set -euo pipefail
umask 077

DB_NAME=${DB_NAME:-jungmanchoo-db}
PASSWORDS=${PASSWORDS:-/etc/jungmanchoo/db-passwords}

# 비밀번호가 든 SQL이 DB 로그에 남지 않게 기록을 끄고 실행한다.
sql() {
  { printf "SET log_statement = 'none'; SET log_min_error_statement = 'panic';\n"; cat; } |
    docker exec -i "$DB_NAME" psql -qAtX -v ON_ERROR_STOP=1 -U postgres -d "$1"
}
exists() { [[ $(sql postgres <<< "SELECT count(*) FROM pg_roles WHERE rolname = '$1';") == 1 ]]; }

check_name() {
  if [[ ! $1 =~ ^[a-z][a-z0-9-]{1,30}$ || $1 =~ ^(postgres|public|none|team|api|backup|pg-.*)$ ]]; then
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
create_member() { create_login "$1" 10 "GRANT team TO \"$1\"; ALTER ROLE \"$1\" SET role = 'team';"; }

# DB가 꺼져 있을 때 "없는 계정"으로 잘못 판단하지 않게 먼저 접속해 본다.
sql postgres <<< 'SELECT 1;' >/dev/null || { echo "DB에 접속할 수 없습니다: $DB_NAME" >&2; exit 1; }

case ${1:-} in
  setup)
    exists team || sql postgres <<< 'CREATE ROLE team NOLOGIN;'
    # 데이터베이스의 주인은 postgres라서 팀원이 통째로 지울 수 없다.
    [[ $(sql postgres <<< "SELECT count(*) FROM pg_database WHERE datname = 'jungmanchoo';") == 1 ]] || sql postgres <<< 'CREATE DATABASE jungmanchoo;'
    # vector는 관리자만 설치할 수 있어서 미리 넣어 둔다.
    sql jungmanchoo <<'SQL'
SET client_min_messages = warning;
REVOKE ALL ON DATABASE jungmanchoo FROM PUBLIC;
GRANT CONNECT, CREATE, TEMPORARY ON DATABASE jungmanchoo TO team;
ALTER SCHEMA public OWNER TO team;
CREATE EXTENSION IF NOT EXISTS vector;
SQL
    create_member api
    # 팀원이 행 단위 보안을 켜도 백업은 전부 읽는다.
    create_login backup 2 'GRANT pg_read_all_data TO backup; ALTER ROLE backup BYPASSRLS; GRANT CONNECT ON DATABASE jungmanchoo TO backup;'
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
    # 그 사람 이름으로 된 테이블은 팀에 넘긴다. 다른 데이터베이스에 남은 것이 있어도 계정을 지울 수 없어서 모두 살핀다.
    mapfile -t databases < <(sql postgres <<< 'SELECT datname FROM pg_database WHERE datallowconn;')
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
  *) echo "사용법: $0 setup | $0 add 이름... | $0 remove 이름" >&2; exit 2 ;;
esac
