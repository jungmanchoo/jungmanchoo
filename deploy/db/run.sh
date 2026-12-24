#!/usr/bin/env bash
# DB 서버에서 PostgreSQL을 켭니다. 이미 있으면 그대로 둡니다. 사용법: sudo db/run.sh
set -euo pipefail
umask 077

DB_ENV=${DB_ENV:-/etc/jungmanchoo/db.env}
DB_NAME=${DB_NAME:-jungmanchoo-db}
DB_PORT=${DB_PORT:-5432}

if docker container inspect "$DB_NAME" >/dev/null 2>&1; then
  echo "이미 있습니다: $DB_NAME"
  docker start "$DB_NAME" >/dev/null
else
  mkdir -p "$(dirname "$DB_ENV")"
  if [[ ! -e $DB_ENV ]]; then
    printf 'POSTGRES_PASSWORD=%s\nPOSTGRES_INITDB_ARGS=--auth-host=scram-sha-256\n' "$(openssl rand -hex 24)" > "$DB_ENV"
  fi
  # clerk도 함께 쓰도록 pgvector가 든 이미지를 쓴다. 이미지의 바탕이 바뀌면 정렬 순서가 달라질 수 있으니, 바꿀 때는 백업해서 옮긴다.
  # 서버 안에서만 접속되게 연다. network_mode를 host로 바꾸면 비밀번호 없이 열릴 수 있다.
  docker run -d --name "$DB_NAME" --restart unless-stopped \
    --memory 2g --shm-size 256m \
    -p "127.0.0.1:$DB_PORT:5432" \
    -v "$DB_NAME:/var/lib/postgresql" \
    --env-file "$DB_ENV" \
    --health-cmd 'pg_isready -h 127.0.0.1 -U postgres' --health-interval 30s --health-start-period 60s --health-start-interval 2s \
    --log-opt max-size=10m --log-opt max-file=3 \
    pgvector/pgvector:0.8.6-pg18 \
    -c log_statement=ddl -c log_connections=on -c "log_line_prefix=%m [%p] %u@%d " >/dev/null
fi

for _ in $(seq 60); do
  if [[ $(docker container inspect -f '{{.State.Health.Status}}' "$DB_NAME") == healthy ]]; then
    echo "켜졌습니다: $DB_NAME"
    exit 0
  fi
  sleep 1
done
echo "60초 안에 켜지지 않았습니다. docker logs $DB_NAME 으로 확인하세요." >&2
exit 1
