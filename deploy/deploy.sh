#!/usr/bin/env bash
# develop의 새 이미지를 받아 web, api, clerk, body-3d를 끊김 없이 바꿔 켭니다. 새 버전을 먼저 켜고, 요청을 넘기고, 하던 요청이 끝나면 옛 버전을 끕니다.
# 새 버전이 안 켜지면 옛 버전이 계속 답합니다. 새 api가 바뀐 표를 쓰면 켜기 전에 백업하고 공유 DB의 표를 바꿉니다. 이전 이미지로 되돌려도 표는 되돌리지 않습니다.
# 사용법: deploy.sh | deploy.sh rollback web | deploy.sh retry web | deploy.sh restart web
set -euo pipefail
# 앞단(front)의 nginx는 다른 계정이라, state/front의 파일을 누구나 읽을 수 있어야 한다.
umask 022

IMAGE_PREFIX=${IMAGE_PREFIX:-ghcr.io/jungmanchoo/jungmanchoo}
STATE_DIR=${STATE_DIR:-/srv/jungmanchoo/state}
# 늦게 켜지는 것이 web과 api를 기다리게 하지 않게 뒤에 둔다. body-3d가 가장 오래 걸린다.
SERVICES=${SERVICES:-web api clerk body-3d}
here=$(dirname "$(readlink -f "$0")")
COMPOSE_FILE=${COMPOSE_FILE:-$here/compose.yml}
# AWS 서버에만 있는 파일이다(aws/compose.yml). 직접 실행할 때도 빠뜨리지 않게 여기서 더한다.
[[ ! -e $here/compose.aws.yml ]] || COMPOSE_FILE+=:$here/compose.aws.yml
BACKUP=${BACKUP:-$here/backup.sh}
COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-jungmanchoo}
export COMPOSE_FILE COMPOSE_PROJECT_NAME STATE_DIR
FRONT=$COMPOSE_PROJECT_NAME-front-1

# 아래 함수들은 if와 || 안에서 불려 set -e가 꺼진다. 실패할 수 있는 명령은 하나씩 확인한다.

# 서비스마다 파일 네 개를 둔다. 이미지는 항상 "저장소/이름@sha256:..." 전체로 적는다.
#   current: 켜려고 한 이미지, healthy: 정상으로 켜진 이미지, previous: 그 전 이미지, failed: 다시 시도하지 않을 이미지들
# front/web.conf에는 앞단이 요청을 보낼 컨테이너를 적는다. 앞단이 다시 읽은 것을 확인하기 전에는 요청이 어디로 가는지 모른다.
value() { cat "$STATE_DIR/$1" 2>/dev/null || true; }
save() { printf '%s\n' "$2" > "$STATE_DIR/$1.tmp" && mv "$STATE_DIR/$1.tmp" "$STATE_DIR/$1"; }
mark_failed() { printf '%s\n' "$2" >> "$STATE_DIR/$1.failed"; }
has_failed() { grep -qxF -- "$2" "$STATE_DIR/$1.failed" 2>/dev/null; }

compose() { WEB_IMAGE=$(value web.current) API_IMAGE=$(value api.current) CLERK_IMAGE=$(value clerk.current) BODY_IMAGE=$(value body-3d.current) docker compose "$@"; }

live() { local line; line=$(value "front/$1.conf"); line=${line##* }; echo "${line%%:*}"; }
point() {
  local port name=$1
  # nginx의 변수 이름에는 -를 쓸 수 없다.
  case $1 in web) port=3000 ;; api) port=4000 ;; clerk) port=4100 ;; body-3d) port=8000 name=body ;; esac
  save "front/$1.conf" "set \$$name $2:$port;"
}
running() { docker inspect -f '{{if .State.Running}}{{.Config.Image}}{{end}}' "$(live "$1")" 2>/dev/null || true; }
health() { docker inspect -f '{{if .State.Running}}{{.State.Health.Status}}{{end}}' "$1" 2>/dev/null || true; }
# Docker가 막 다시 켜졌으면 컨테이너가 켜지는 중이다. 60초까지만 기다렸다가 상태를 답한다.
health_after_start() {
  local i state
  for ((i = 0; i < 60; i++)); do
    state=$(health "$1")
    [[ $state == starting ]] || break
    sleep 1
  done
  echo "$state"
}
image_of() { docker inspect -f '{{.Config.Image}}' "$1" 2>/dev/null || true; }
# 답하기로 한 컨테이너 말고 남아 있는 것. 이름이 web-1인 것은 앞단을 두기 전의 컨테이너다.
others() {
  local container live
  live=$(live "$1")
  for container in "$COMPOSE_PROJECT_NAME-$1"{,-a,-b}-1; do
    [[ $container == "$live" ]] || ! docker inspect -f '{{.State.Running}}' "$container" >/dev/null 2>&1 || echo "$container"
  done
}
discard() { docker stop "$1" >/dev/null && docker rm "$1" >/dev/null; }

# 바꿀 것이 없을 때도, 켜져 있기만 하고 정상이 아니면 실패로 끝내 로그에 남긴다.
still_healthy() {
  [[ $(health "$(live "$1")") != unhealthy ]] || { echo "$1: 켜져 있지만 정상이 아닙니다. 로그를 확인하세요."; return 1; }
}

# 앞단이 꺼져 있으면 켠다. 켜져 있는 것은 다시 만들지 않는다. alert.sh는 서비스 이름으로 시작하는 줄만 보내서 web으로 적는다.
front_up() {
  local s
  mkdir -p "$STATE_DIR/front" || return 1
  for s in web api clerk body-3d; do
    [[ -n $(live "$s") ]] || point "$s" "$COMPOSE_PROJECT_NAME-$s-1" || return 1
  done
  [[ $(docker inspect -f '{{.State.Running}}' "$FRONT" 2>/dev/null) != true ]] || return 0
  echo "web: 앞단(front)이 꺼져 있어 켭니다."
  compose up -d --no-deps --wait --wait-timeout 60 front || { echo "web: 앞단(front)이 켜지지 않아 배포를 멈춥니다."; return 1; }
}

# 이미지 탓이 아닌 문제를 먼저 거른다. 오류 내용에 비밀번호가 섞일 수 있어 그대로 보여 주지 않는다.
ready() {
  save "$1.check" ok || { echo "$1: $STATE_DIR 에 쓸 수 없습니다."; return 1; }
  rm -f "$STATE_DIR/$1.check"
  compose config -q 2>/dev/null || { echo "$1: compose.yml, api.env, clerk.env 가운데 잘못된 파일이 있습니다."; return 1; }
  docker exec "$FRONT" nginx -t 2>/dev/null || { echo "$1: 앞단(front)이 꺼졌거나 front/default.conf가 잘못됐습니다."; return 1; }
}

# 앞단에서 요청을 맡는 프로세스의 번호
workers() { docker top "$FRONT" -eo pid,args | awk '/nginx: worker process/ { print $1 }'; }

# 앞단이 바뀐 파일을 읽고, 옛 프로세스가 하던 요청을 모두 끝낼 때까지 기다린다. nginx -s reload는 신호만 보내고 바로 끝난다.
# 요청이 넘어간 것을 확인하지 못하면 2로 끝난다. 그때는 어느 컨테이너도 끄면 안 된다.
reload_front() {
  local old now i switched=
  old=$(workers) && [[ -n $old ]] || return 2
  docker exec "$FRONT" nginx -t 2>/dev/null && docker exec "$FRONT" nginx -s reload 2>/dev/null || return 2
  for ((i = 0; i < 150; i++)); do
    sleep 0.5
    # 목록을 못 보거나 비어 있으면 끝난 것으로 치지 않는다.
    if now=$(workers) && [[ -n $now ]]; then
      if grep -qvxF -- "$old" <<< "$now"; then switched=1; fi
      if [[ -n $switched ]] && ! grep -qxF -- "$old" <<< "$now"; then return 0; fi
    fi
    # 10초가 지나도 새 프로세스가 안 보이면 다시 읽지 못한 것이다.
    [[ -n $switched || $i -lt 20 ]] || return 2
  done
  echo "$1: 75초가 지나도 끝나지 않은 요청이 있어 더 기다리지 않습니다."
}

# 새 버전이 답하는 것을 확인한 뒤 기록한다. rollback으로 돌아왔으면 버린 버전을 previous로 남기지 않는다.
record() {
  local s=$1 new=$2 old
  old=$(value "$s.healthy")
  if [[ $(value "$s.previous") == "$new" ]] && has_failed "$s" "$old"; then
    rm -f "$STATE_DIR/$s.previous"
  elif [[ -n $old && $old != "$new" ]]; then
    save "$s.previous" "$old" || return 1
  fi
  save "$s.healthy" "$new" && save "$s.current" "$new"
}
forget_current() {
  if [[ -n $(value "$1.healthy") ]]; then save "$1.current" "$(value "$1.healthy")"; else rm -f "$STATE_DIR/$1.current"; fi
}

# 지난 실행이 중간에 끊겼으면 컨테이너를 하나로 맞추고 기록을 고친다. 무엇을 하든 먼저 부른다.
settle() {
  local s=$1 container image current started=
  current=$(value "$s.current")
  if [[ -n $(others "$s") ]]; then
    if [[ $(health_after_start "$(live "$s")") != healthy ]]; then
      for container in $(others "$s"); do
        [[ $(health_after_start "$container") == healthy ]] || continue
        echo "$s: 답하던 컨테이너가 정상이 아니어서 $container 로 넘깁니다."
        point "$s" "$container" || return 2
        break
      done
    fi
    reload_front "$s" || { echo "$s: 요청이 넘어갔는지 확인하지 못해 둘 다 켜 둡니다. 다음 실행에서 다시 확인합니다."; return 2; }
    for container in $(others "$s"); do
      if [[ $(health "$container") == healthy && $(image_of "$container") == "$current" ]]; then
        # 지운 뒤에는 정상으로 켜졌던 것을 알 수 없으므로 기록부터 고친다.
        started=1
        forget_current "$s" || { echo "$s: $STATE_DIR 에 쓸 수 없어 둘 다 켜 둡니다."; return 2; }
      fi
      discard "$container" || { echo "$s: 옛 컨테이너를 지우지 못했습니다: $container"; return 2; }
    done
  fi

  # current가 healthy와 같은데 다른 버전이 답하고 있으면, 넘기다 만 새 버전만 살아남은 것이다.
  image=$(running "$s")
  if [[ -n $image && $image != "$(value "$s.healthy")" && ($image == "$current" || $current == "$(value "$s.healthy")") ]]; then
    record "$s" "$image" || return 2
    echo "$s: 끊겼던 배포를 마쳤습니다: $image"
  elif [[ -n $current && $current != "$(value "$s.healthy")" ]]; then
    echo "$s: 지난 배포가 중간에 끊겼습니다: $current"
    # 정상으로 켜졌는데 요청만 넘기지 못했으면 이미지 탓이 아니므로 다시 시도한다.
    [[ -n $started ]] || mark_failed "$s" "$current" || return 2
    forget_current "$s" || return 2
  fi
}

# 새 api는 첫 요청에 DB에 접속하고 코드를 읽느라 앱 서버에서 10초 넘게 걸린다. 손님보다 먼저 한 번 물어 둔다.
# /health는 DB를 보지 않아 이것을 대신하지 못한다. DB가 멈춘 것은 이미지 탓이 아니므로 답하지 못해도 넘긴다.
warm() {
  [[ $1 == api ]] || return 0
  docker exec "$2" node -e "fetch('http://127.0.0.1:4000/products?limit=1', { signal: AbortSignal.timeout(60000) }).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" ||
    echo "$1: 새 버전이 상품을 답하지 못했지만 요청을 넘깁니다. DB와 로그를 확인하세요."
}

# 비어 있는 자리에 이미지를 켜고 요청을 넘긴다. 0: 넘김, 1: 이미지가 안 켜짐, 2: 넘기지 못함(이미지 탓이 아님)
# 1과 2에서는 옛 컨테이너가 계속 답한다.
switch_to() {
  local s=$1 image=$2 old slot=a new
  old=$(live "$s")
  [[ $old != "$COMPOSE_PROJECT_NAME-$s-a-1" ]] || slot=b
  new=$COMPOSE_PROJECT_NAME-$s-$slot-1
  save "$s.current" "$image" || return 2
  if ! compose up -d --no-deps --force-recreate --wait --wait-timeout 90 "$s-$slot"; then
    discard "$new" || true
    forget_current "$s" || true
    return 1
  fi
  warm "$s" "$new"
  if ! point "$s" "$new" || ! reload_front "$s"; then
    # 앞단이 이미 새 컨테이너로 보내고 있을 수 있어 둘 다 켜 둔다. 다음 실행의 settle이 하나로 맞춘다.
    point "$s" "$old" && forget_current "$s" || true
    echo "$s: 요청을 넘기지 못해 둘 다 켜 둡니다. 다음 실행에서 다시 시도합니다."
    return 2
  fi
  if docker inspect -f '{{.State.Running}}' "$old" >/dev/null 2>&1; then
    discard "$old" || echo "$s: 옛 컨테이너를 지우지 못했습니다. 다음 실행에서 지웁니다: $old"
  fi
}

# 정상이던 버전을 다시 켠다.
restore() {
  local healthy
  healthy=$(value "$1.healthy")
  [[ -n $healthy ]] || { echo "$1: 되돌릴 이전 버전이 없어 멈춥니다."; return 1; }
  if switch_to "$1" "$healthy"; then
    echo "$1: 정상 버전을 켰습니다: $healthy"
  else
    echo "$1: 되돌리기도 실패했습니다. 로그를 확인하세요: $healthy"
    return 1
  fi
}

# 새 api 이미지로 명령 하나를 실행한다. 켜져 있는 api는 그대로 둔다.
in_new_api() {
  local image=$1; shift
  API_IMAGE=$image docker compose run --rm -T --no-deps api-a "$@" < /dev/null
}

# 새 api가 읽을 표를 먼저 바꾼다. 실패하면 새 api를 켜지 않고, 지금 api가 옛 표로 계속 답한다.
migrate() {
  local new=$1 code=0
  in_new_api "$new" node prisma/pending.mjs || code=$?
  case $code in
    0) return 0 ;;
    10) ;;
    11)
      echo "api: 값이 사라지거나 지금 버전이 멈출 수 있는 표 변경이 있어 멈춥니다. 직접 반영한 뒤 $0 retry api 를 실행하세요."
      mark_failed api "$new"
      return 1 ;;
    *) echo "api: 바꿀 표가 있는지 확인하지 못했습니다. 지금 버전을 그대로 둡니다."; return 1 ;;
  esac
  "$BACKUP" || { echo "api: 백업하지 못해 표를 바꾸지 않습니다. 지금 버전을 그대로 둡니다."; return 1; }
  # 다시 시도하면 1분마다 백업이 쌓이므로 실패로 적는다.
  in_new_api "$new" node_modules/.bin/prisma migrate deploy ||
    { echo "api: 표를 바꾸지 못했습니다. api/prisma/README.md의 '자동으로 반영하지 못했을 때'를 보세요."; mark_failed api "$new"; return 1; }
  echo "api: 표를 바꿨습니다."
}

remove_old_images() {
  local image
  docker image ls --digests --format '{{.Repository}}@{{.Digest}}' | sort -u | while read -r image; do
    [[ $image == "$IMAGE_PREFIX-$1@sha256:"* ]] || continue
    [[ $image == "$(value "$1.healthy")" || $image == "$(value "$1.previous")" ]] && continue
    docker image rm "$image" >/dev/null || echo "$1: 오래된 이미지를 지우지 못했습니다: $image"
  done
}

deploy() {
  local s=$1 tag="$IMAGE_PREFIX-$1:develop" healthy new code=0
  settle "$s" || return 1
  healthy=$(value "$s.healthy")
  if [[ $(running "$s") != "$healthy" ]]; then
    ready "$s" || return 1
    echo "$s: 켜져 있어야 할 버전이 꺼져 있습니다."
    restore "$s" || return 1
  fi

  docker pull -q "$tag" >/dev/null || { echo "$s: 이미지를 받지 못했습니다. 지금 버전을 그대로 둡니다."; return 1; }
  new=$(docker image inspect -f '{{range .RepoDigests}}{{println .}}{{end}}' "$tag" | awk -v p="$IMAGE_PREFIX-$s@" 'index($0, p) == 1 && !n++')
  [[ -n $new ]] || { echo "$s: 받은 이미지의 번호를 알 수 없습니다: $tag"; return 1; }
  if [[ $new == "$healthy" ]] || has_failed "$s" "$new"; then
    # 새 버전이 올라가지 않은 것이 잊히지 않게, 건너뛰는 동안은 1분마다 남긴다.
    [[ $new == "$healthy" ]] || echo "$s: 실패한 새 버전을 건너뜁니다. 고친 버전이 올라올 때까지 지금 상태를 그대로 둡니다."
    still_healthy "$s"
    return
  fi

  # 태그가 다음 버전으로 옮겨 가도 이 이미지가 남도록 번호로 한 번 더 받는다.
  docker pull -q "$new" >/dev/null || { echo "$s: 이미지를 받지 못했습니다. 지금 버전을 그대로 둡니다."; return 1; }
  ready "$s" || return 1
  if [[ $s == api ]]; then migrate "$new" || return 1; fi

  echo "$s: 새 버전을 켭니다: $new"
  switch_to "$s" "$new" || code=$?
  if [[ $code == 0 ]]; then
    record "$s" "$new" || { echo "$s: 켜졌지만 기록하지 못했습니다."; return 1; }
    echo "$s: 새 버전이 켜졌습니다."
    remove_old_images "$s" || echo "$s: 오래된 이미지를 정리하지 못했습니다."
  elif [[ $code == 1 ]]; then
    echo "$s: 새 버전이 켜지지 않았습니다. 지금 버전을 그대로 둡니다: $new"
    mark_failed "$s" "$new"
    return 1
  else
    return 1
  fi
}

rollback() {
  local s=$1 previous healthy container code=0 unwanted=
  healthy=$(value "$s.healthy")
  for container in $(others "$s"); do unwanted=$(image_of "$container"); done
  settle "$s" || { echo "$s: 아직 돌아가지 못했습니다. $0 rollback $s 를 다시 실행하세요."; return 1; }
  previous=$(value "$s.previous")
  # 새 버전을 넘기다 만 채였으면 그 버전에서 돌아가려는 것이다. 답하던 버전까지 버리지 않는다.
  if [[ -n $unwanted && $unwanted != "$healthy" && $unwanted != "$previous" && $(value "$s.healthy") == "$healthy" ]]; then
    mark_failed "$s" "$unwanted" || return 1
    echo "$s: 넘기다 만 새 버전을 버렸습니다. 지금 버전을 그대로 둡니다: $healthy"
    return
  fi
  [[ -n $previous ]] || { echo "$s: 돌아갈 이전 버전이 없습니다."; return 1; }
  ready "$s" || return 1
  mark_failed "$s" "$(value "$s.healthy")"
  switch_to "$s" "$previous" || code=$?
  if [[ $code == 0 ]]; then
    record "$s" "$previous" || return 1
    echo "$s: $previous 버전으로 돌아갔습니다. 다음 새 버전부터 다시 자동으로 배포합니다."
  elif [[ $code == 1 ]]; then
    echo "$s: 이전 버전이 켜지지 않아 지금 버전을 그대로 둡니다: $previous"
    return 1
  else
    echo "$s: 아직 돌아가지 못했습니다. $0 rollback $s 를 다시 실행하세요."
    return 1
  fi
}

# 손님의 요청처럼 앞단을 거쳐 서비스마다 물어본다. Docker는 계속 죽었다 켜지는 컨테이너도 켜져 있다고 하므로 상태가 아니라 답을 본다.
# aws/stack.yml의 SiteFailures가 FAIL로 시작하는 줄을 센다. 배포가 끝난 상태는 바꾸지 않는다.
report() {
  local code=$? s url silent=
  for s in $SERVICES; do
    case $s in web) url=301/ ;; api) url=401/health ;; clerk) url=501/health ;; body-3d) url=801/health ;; esac
    curl -fsS -m 10 -o /dev/null "http://127.0.0.1:$url" 2>/dev/null || silent+=" $s"
  done
  [[ $code == 0 && -z $silent ]] || echo "FAIL 배포가 $code(으)로 끝났습니다. 답하지 않는 서비스:${silent:- 없음}"
}

command=${1:-run}
if [[ $command != run && " web api clerk body-3d " != *" ${2:-} "* ]] || [[ ! $command =~ ^(run|rollback|retry|restart)$ ]]; then
  echo "사용법: $0 | $0 rollback web|api|clerk|body-3d | $0 retry web|api|clerk|body-3d | $0 restart web|api|clerk|body-3d" >&2
  exit 2
fi

[[ $command != run ]] || trap report EXIT
# 직접 실행하다 SSH가 끊겨도 바꾸던 것을 끝까지 마친다.
trap '' HUP
mkdir -p "$STATE_DIR"
exec 9> "$STATE_DIR/lock"
flock -w 300 9 || { echo "다른 배포가 끝나지 않았습니다." >&2; exit 1; }
[[ $command == retry ]] || front_up || exit 1

case $command in
  rollback) rollback "$2" ;;
  retry) rm -f "$STATE_DIR/$2.failed"; echo "$2: 실패 기록을 지웠습니다. 다음 확인 때 다시 시도합니다." ;;
  restart) settle "$2" && ready "$2" && restore "$2" || exit 1 ;;
  run)
    result=0
    for service in $SERVICES; do deploy "$service" || result=1; done
    exit "$result"
    ;;
esac
