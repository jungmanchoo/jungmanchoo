#!/usr/bin/env bash
# 이미지를 서버와 같은 설정으로 켜서 응답과 종료를 확인합니다. 사용법: smoke.sh web|api|clerk 이미지
set -euo pipefail

service=$1 image=$2
cd "$(dirname "$(readlink -f "$0")")"
API_ENV_FILE=$(mktemp) CLERK_ENV_FILE=$(mktemp)
export WEB_IMAGE=$image API_IMAGE=$image CLERK_IMAGE=$image API_ENV_FILE CLERK_ENV_FILE
# api와 clerk는 DB 주소가 없으면 켜지지 않는다. /health는 DB나 AI에 묻지 않으므로 없는 주소를 준다.
echo 'DATABASE_URL=postgresql://smoke@localhost/smoke' | tee "$API_ENV_FILE" > "$CLERK_ENV_FILE"
printf '%s\n' LLM_BASE_URL=http://localhost/v1 LLM_API_KEY=smoke LLM_MODEL=smoke SHOP_API_URL=http://api:4000 >> "$CLERK_ENV_FILE"
compose() { docker compose -p "jungmanchoo-smoke-$service" "$@"; }
db=jungmanchoo-smoke-db
trap 'docker rm -fv "$db" >/dev/null 2>&1; compose down -t 3 >/dev/null 2>&1; rm -f "$API_ENV_FILE" "$CLERK_ENV_FILE"' EXIT

# deploy.sh와 같은 명령으로 빈 DB의 표를 바꿔 본다. 필요한 파일이 이미지에 빠졌거나 읽기 전용이라 못 쓰면 여기서 실패한다.
check_tables() {
  local image code=0
  image=$(sed -n 's/^ *image: *//p' ../api/compose.yml)
  docker run -d --name "$db" --network "jungmanchoo-smoke-${service}_default" -e POSTGRES_USER=smoke -e POSTGRES_HOST_AUTH_METHOD=trust "$image" >/dev/null
  # 처음 켤 때 서버를 한 번 껐다 켜므로, 밖에서 오는 연결을 받을 때까지 기다린다.
  timeout 60 bash -c "until docker exec $db pg_isready -q -h 127.0.0.1 -U smoke; do sleep 0.5; done"
  echo "DATABASE_URL=postgresql://smoke@$db/smoke" > "$API_ENV_FILE"
  compose run --rm -T --no-deps api node_modules/.bin/prisma migrate deploy < /dev/null || { echo "FAIL api: 표를 바꾸지 못했습니다."; exit 1; }
  compose run --rm -T --no-deps api node prisma/pending.mjs < /dev/null || code=$?
  [[ $code == 0 ]] || { echo "FAIL api: 표를 바꾼 뒤에도 남은 migration이 있습니다: $code"; exit 1; }
}

if ! compose up -d --no-deps --wait --wait-timeout 90 "$service"; then
  compose logs "$service"
  exit 1
fi

case $service in
  api|clerk)
    if [[ $service == api ]]; then port=400; else port=500; fi
    body=$(curl -fsS "http://127.0.0.1:$port/health")
    [[ $body == '{"status":"ok"}' ]] || { echo "FAIL $service: /health 응답이 다릅니다: $body"; exit 1; }
    # 종료 신호를 받지 않으면 배포할 때마다 강제로 꺼질 때까지 기다리고, 하던 답이 끊긴다.
    container=$(compose ps -q "$service")
    compose stop -t 10 "$service" 2>/dev/null
    code=$(docker inspect -f '{{.State.ExitCode}}' "$container")
    [[ $code != 137 ]] || { echo "FAIL $service: 스스로 꺼지지 않아 강제로 껐습니다."; exit 1; }
    [[ $service == clerk ]] || check_tables
    ;;
  web)
    # 첫 화면만 보면 CSS와 JS가 빠진 이미지도 통과하므로 파일 하나를 함께 받아 본다.
    page=$(curl -fsS http://127.0.0.1:300/)
    file=$(grep -oE '/_next/static/[^"\\ ]+\.(css|js)' <<< "$page" | sort -u | awk 'NR == 1')
    [[ -n $file ]] || { echo "FAIL web: 첫 화면에 /_next/static 파일이 없습니다."; exit 1; }
    curl -fsS -o /dev/null "http://127.0.0.1:300$file"
    ;;
esac
echo "PASS $service"
