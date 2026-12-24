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
  if [[ ! $1 =~ ^[a-z][a-z0-9-]{1,30}$ || $1 =~ ^(postgres|public|none|team|pg-.*)$ ]]; then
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

case ${1:-} in
  setup)
    if ! exists team; then
      # 데이터베이스의 주인은 postgres라서 팀원이 통째로 지울 수 없다.
      printf 'CREATE ROLE team NOLOGIN;\nCREATE DATABASE jungmanchoo;\n' | sql postgres
      sql jungmanchoo <<'SQL'
REVOKE ALL ON DATABASE jungmanchoo FROM PUBLIC;
GRANT CONNECT, CREATE, TEMPORARY ON DATABASE jungmanchoo TO team;
ALTER SCHEMA public OWNER TO team;
SQL
    fi
    create_member api
    create_login backup 2 'GRANT pg_read_all_data TO backup; GRANT CONNECT ON DATABASE jungmanchoo TO backup;'
    ;;
  add)
    shift
    [[ $# -gt 0 ]] || { echo "이름을 적어 주세요." >&2; exit 2; }
    for name in "$@"; do check_name "$name"; done
    for name in "$@"; do create_member "$name"; done
    ;;
  remove)
    check_name "${2:-}"
    [[ $2 != api && $2 != backup ]] || { echo "서버가 쓰는 계정이라 지우지 않습니다: $2" >&2; exit 2; }
    exists "$2" || { echo "없는 계정입니다: $2" >&2; exit 1; }
    printf "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = '%s';\nDROP ROLE \"%s\";\n" "$2" "$2" | sql jungmanchoo >/dev/null
    sed -i "/^$2 /d" "$PASSWORDS"
    echo "지웠습니다: $2"
    ;;
  *) echo "사용법: $0 setup | $0 add 이름... | $0 remove 이름" >&2; exit 2 ;;
esac
