#!/usr/bin/env bash
# 이미지를 서버와 같은 설정으로 켜서 응답과 종료를 확인하고, deploy.sh로 바꿔 켜는 동안 요청이 끊기지 않는지 봅니다.
# 사용법: smoke.sh web|api|clerk|body-3d 이미지
set -euo pipefail

service=$1 image=$2
cd "$(dirname "$(readlink -f "$0")")"
case $service in
  web) url=http://127.0.0.1:301 page=/ ;;
  api) url=http://127.0.0.1:401 page=/health ;;
  clerk) url=http://127.0.0.1:501 page=/health ;;
  body-3d) url=http://127.0.0.1:801 page=/health ;;
esac
work=$(mktemp -d)
export COMPOSE_PROJECT_NAME=jungmanchoo-smoke-$service STATE_DIR=$work/state
export WEB_IMAGE=$image API_IMAGE=$image CLERK_IMAGE=$image BODY_IMAGE=$image API_ENV_FILE=$work/api.env CLERK_ENV_FILE=$work/clerk.env
# api와 clerk는 DB 주소가 없으면 켜지지 않는다. /health는 DB나 AI에 묻지 않으므로 없는 주소를 준다.
echo 'DATABASE_URL=postgresql://smoke@localhost/smoke' | tee "$API_ENV_FILE" > "$CLERK_ENV_FILE"
printf '%s\n' LLM_BASE_URL=http://localhost/v1 LLM_API_KEY=smoke LLM_MODEL=smoke >> "$CLERK_ENV_FILE"
db=jungmanchoo-smoke-db
trap 'touch "$work/stop"; docker rm -fv "$db" >/dev/null 2>&1; docker compose down -t 3 >/dev/null 2>&1; wait; rm -rf "$work"' EXIT

fail() { echo "FAIL $service: $1"; docker compose logs --tail 50; exit 1; }
containers() { docker ps -aq --filter "name=^$COMPOSE_PROJECT_NAME-$service-"; }
# deploy.sh는 정상이던 이미지를 다시 켠다. 처음에는 이 이미지가 정상이었다고 적어 두고 켠다.
restart() {
  ./deploy.sh restart "$service" || fail "deploy.sh가 켜지 못했습니다."
  [[ $(containers | wc -l) == 1 ]] || fail "컨테이너가 하나만 남아야 합니다."
  curl -fsS -m 5 -o /dev/null "$url$page" || fail "바꿔 켠 뒤에 답하지 않습니다."
}
mkdir "$STATE_DIR"
echo "$image" > "$STATE_DIR/$service.healthy"
restart

case $service in
  api|clerk)
    body=$(curl -fsS "$url/health")
    [[ $body == '{"status":"ok"}' ]] || fail "/health 응답이 다릅니다: $body"
    ;;
  web)
    # 첫 화면만 보면 CSS와 JS가 빠진 이미지도 통과하므로 파일 하나를 함께 받아 본다.
    file=$(curl -fsS "$url/" | grep -oE '/_next/static/[^"\\ ]+\.(css|js)' | sort -u | awk 'NR == 1') || true
    [[ -n $file ]] || fail "첫 화면에 /_next/static 파일이 없습니다."
    curl -fsS -o /dev/null "$url$file"
    ;;
  body-3d)
    # 켤 때 두 모델을 한 번씩 돌려 보므로, 답하면 모델까지 든 이미지다.
    body=$(curl -fsS "$url/health")
    [[ $body == '{"ok":true}' ]] || fail "/health 응답이 다릅니다: $body"
    ;;
esac

# 바꿔 켜는 동안 0.1초마다 묻는다. 하나라도 실패하면 안 된다.
ask() {
  until [[ -e $work/stop ]]; do
    curl -fsS -m 5 -o /dev/null "$url$page" 2>> "$work/errors" || true
    echo >> "$work/asked"
    sleep 0.1
  done
}
# 30초쯤 걸려 보내는 90KB짜리 로그인. 바뀌기 전에 시작한 요청이 끝까지 답을 받는지 본다. 값이 틀려서 DB에 묻기 전에 거절된다.
login() { curl -sS -m 90 -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -d "@$work/login.json" "$@" "$url/auth/login" || true; }

if [[ $service == api ]]; then
  printf '{"email":"smoke@example.com","password":"%s"}' "$(head -c 90000 /dev/zero | tr '\0' x)" > "$work/login.json"
  expected=$(login)
  [[ $expected == 4?? ]] || fail "너무 긴 비밀번호를 거절하지 않습니다: $expected"
  { code=$(login --limit-rate 3k); echo "$code" > "$work/slow"; } &
  sleep 1
fi
ask &
restart
if [[ $service == api ]]; then
  # 옛 컨테이너는 하던 요청이 끝난 뒤에 꺼지므로, 여기서는 이미 답을 받았어야 한다.
  sleep 1
  [[ $(cat "$work/slow" 2>/dev/null) == "$expected" ]] || fail "바꿔 켜는 동안 하던 요청이 끊겼습니다."
  [[ $work/slow -nt $STATE_DIR/front/api.conf ]] || fail "바뀌기 전에 요청이 끝나 확인이 되지 않았습니다. 더 천천히 보내야 합니다."
fi
touch "$work/stop"
wait
[[ ! -s $work/errors ]] || { sort "$work/errors" | uniq -c; fail "바꿔 켜는 동안 요청이 끊겼습니다."; }
echo "$service: 바꿔 켜는 동안 $(wc -l < "$work/asked")번 물었고 모두 답했습니다."

# 배포가 끊겨 둘 다 켜진 채로 서버가 다시 켜진 경우. 그 뒤의 실행이 하나로 맞춘다.
for slot in a b; do docker compose up -d --no-deps --no-recreate --wait --wait-timeout 90 "$service-$slot"; done
mapfile -t all < <(containers)
docker restart "$COMPOSE_PROJECT_NAME-front-1" "${all[@]}" >/dev/null
docker compose up -d --no-deps --no-recreate --wait --wait-timeout 90 front "$service-a" "$service-b"
restart

if [[ $service != web ]]; then
  # 종료 신호를 받지 않으면 배포할 때마다 강제로 꺼질 때까지 기다린다.
  container=$(containers)
  docker stop -t 10 "$container" >/dev/null
  [[ $(docker inspect -f '{{.State.ExitCode}}' "$container") != 137 ]] || fail "스스로 꺼지지 않아 강제로 껐습니다."
fi

if [[ $service == api ]]; then
  # deploy.sh와 같은 명령으로 빈 DB의 표를 바꿔 본다. 필요한 파일이 이미지에 빠졌거나 읽기 전용이라 못 쓰면 여기서 실패한다.
  db_image=$(sed -n 's/^ *image: *//p' ../api/compose.yml)
  docker run -d --name "$db" --network "${COMPOSE_PROJECT_NAME}_default" -e POSTGRES_USER=smoke -e POSTGRES_HOST_AUTH_METHOD=trust "$db_image" >/dev/null
  # 처음 켤 때 서버를 한 번 껐다 켜므로, 밖에서 오는 연결을 받을 때까지 기다린다.
  timeout 60 bash -c "until docker exec $db pg_isready -q -h 127.0.0.1 -U smoke; do sleep 0.5; done"
  echo "DATABASE_URL=postgresql://smoke@$db/smoke" > "$API_ENV_FILE"
  docker compose run --rm -T --no-deps api-a node_modules/.bin/prisma migrate deploy < /dev/null || fail "표를 바꾸지 못했습니다."
  code=0
  docker compose run --rm -T --no-deps api-a node prisma/pending.mjs < /dev/null || code=$?
  [[ $code == 0 ]] || fail "표를 바꾼 뒤에도 남은 migration이 있습니다: $code"
fi
echo "PASS $service"
