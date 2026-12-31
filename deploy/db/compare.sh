#!/usr/bin/env bash
# 두 DB가 같은지 견줍니다. DB를 옮긴 뒤 서버를 켜기 전에 씁니다. 읽기만 하고, 손님의 값은 보여 주지 않습니다.
# 정의(표, 주인, 권한, 행 단위 보안, 트리거, 함수 등 pg_dump가 적는 모든 것)와 표마다 줄 수와 내용의 지문(md5), 시퀀스, 확장의 버전을 봅니다.
# 계정의 비밀번호와 설정은 보지 않습니다.
# 사용법: sudo db/compare.sh 옛.env 새.env   (backup.env와 같은 모양. backup 계정이면 모두 읽을 수 있습니다)
# 끝 번호: 0 같음, 1 다름, 2 견주지 못함
set -euo pipefail
umask 077

[[ $# -eq 2 ]] || { echo "사용법: $0 옛.env 새.env" >&2; exit 2; }
DB_NETWORK=${DB_NETWORK:-bridge}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

list() { # env 파일
  local cert mount=()
  cert=$(sed -n 's/^PGSSLROOTCERT=//p' "$1")
  [[ -z $cert ]] || mount=(-v "$cert:$cert:ro")
  # restrict 줄은 pg_dump가 실행할 때마다 다르게 적고, Dumped 줄은 서버의 버전이다.
  # SESSION AUTHORIZATION은 권한을 누가 주었는지다. 복원하면 주인이 준 것으로 바뀌고, 권한은 같다.
  docker run --rm -i --log-driver none --network "$DB_NETWORK" --env-file "$1" "${mount[@]}" postgres:18 bash -c \
    'set -euo pipefail; pg_dump --schema-only | grep -vE "^(\\\\(un)?restrict |-- Dumped |(RE)?SET SESSION AUTHORIZATION)"; psql -qAtX -v ON_ERROR_STOP=1' <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL timezone = 'UTC';
-- 행 단위 보안 때문에 못 읽는 줄이 있으면 빼고 세지 말고 실패한다.
SET LOCAL row_security = off;
SELECT line FROM (
  SELECT format('%s.%s 줄과 내용: %s', nspname, relname, (xpath('/row/v/text()', query_to_xml(format(
    $$SELECT count(*) || ' ' || coalesce(md5(string_agg(md5((one.*)::text), '' ORDER BY md5((one.*)::text) COLLATE "C")), '-') AS v FROM %I.%I AS one$$, nspname, relname), false, true, '')))[1]) AS line
    FROM pg_class JOIN pg_namespace ON pg_namespace.oid = relnamespace WHERE relkind IN ('r', 'm') AND nspname !~ '^pg_' AND nspname <> 'information_schema'
  UNION ALL
  SELECT format('%s.%s 시퀀스: %s', schemaname, sequencename, last_value) FROM pg_sequences
  UNION ALL
  SELECT format('확장: %s %s', extname, extversion) FROM pg_extension
  UNION ALL
  SELECT format('데이터베이스 권한: %s %s', CASE grantee WHEN 0 THEN 'PUBLIC' ELSE grantee::regrole::text END, privilege_type)
    FROM pg_database, aclexplode(coalesce(datacl, acldefault('d', datdba))) WHERE datname = current_database()
  UNION ALL
  SELECT format('큰 객체: %s', count(*)) FROM pg_largeobject_metadata
) AS lines ORDER BY line COLLATE "C";
ROLLBACK;
SQL
}

for side in 1 2; do
  [[ -r ${!side} ]] || { echo "파일을 읽을 수 없습니다: ${!side}" >&2; exit 2; }
  list "${!side}" > "$work/$side" || { echo "DB를 읽지 못했습니다: ${!side}" >&2; exit 2; }
  # 빈 DB 둘을 견주고 같다고 하지 않는다.
  grep -q ' 줄과 내용: ' "$work/$side" || { echo "표가 없습니다: ${!side}" >&2; exit 2; }
done

if diff "$work/1" "$work/2" > "$work/diff"; then
  echo "같습니다. 표 $(grep -c ' 줄과 내용: ' "$work/1")개, 줄 $(awk '/ 줄과 내용: / {n += $(NF - 1)} END {print n}' "$work/1")개"
else
  echo "다릅니다. <는 옛 DB, >는 새 DB입니다."
  grep '^[<>] .' "$work/diff"
  exit 1
fi
