#!/usr/bin/env bash
# develop의 새 이미지를 받아 web, api, clerk를 바꿔 켜고, 안 켜지면 이전 이미지로 되돌립니다.
# 새 api가 바뀐 표를 쓰면 켜기 전에 백업하고 공유 DB의 표를 바꿉니다. 이전 이미지로 되돌려도 표는 되돌리지 않습니다.
# 사용법: deploy.sh | deploy.sh rollback web | deploy.sh retry web | deploy.sh restart web
set -euo pipefail

IMAGE_PREFIX=${IMAGE_PREFIX:-ghcr.io/jungmanchoo/jungmanchoo}
STATE_DIR=${STATE_DIR:-/srv/jungmanchoo/state}
# clerk가 늦게 켜져도 web과 api가 기다리지 않게 clerk를 마지막에 둔다.
SERVICES=${SERVICES:-web api clerk}
here=$(dirname "$(readlink -f "$0")")
COMPOSE_FILE=${COMPOSE_FILE:-$here/compose.yml}
BACKUP=${BACKUP:-$here/backup.sh}
COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-jungmanchoo}
export COMPOSE_FILE COMPOSE_PROJECT_NAME

# 아래 함수들은 if와 || 안에서 불려 set -e가 꺼진다. 실패할 수 있는 명령은 하나씩 확인한다.

# 서비스마다 파일 네 개를 둔다. 이미지는 항상 "저장소/이름@sha256:..." 전체로 적는다.
#   current: 켜려고 한 이미지, healthy: 정상으로 켜진 이미지, previous: 그 전 이미지, failed: 다시 시도하지 않을 이미지들
value() { cat "$STATE_DIR/$1" 2>/dev/null || true; }
save() { printf '%s\n' "$2" > "$STATE_DIR/$1.tmp" && mv "$STATE_DIR/$1.tmp" "$STATE_DIR/$1"; }
mark_failed() { printf '%s\n' "$2" >> "$STATE_DIR/$1.failed"; }

compose() { WEB_IMAGE=$(value web.current) API_IMAGE=$(value api.current) CLERK_IMAGE=$(value clerk.current) docker compose "$@"; }
running() { docker inspect -f '{{if .State.Running}}{{.Config.Image}}{{end}}' "$COMPOSE_PROJECT_NAME-$1-1" 2>/dev/null || true; }

# 바꿀 것이 없을 때도, 켜져 있기만 하고 정상이 아니면 실패로 끝내 로그에 남긴다.
still_healthy() {
  [[ $(docker inspect -f '{{if .State.Running}}{{.State.Health.Status}}{{end}}' "$COMPOSE_PROJECT_NAME-$1-1" 2>/dev/null) != unhealthy ]] ||
    { echo "$1: 켜져 있지만 정상이 아닙니다. 로그를 확인하세요."; return 1; }
}

# 이미지 탓이 아닌 문제를 먼저 거른다. 오류 내용에 비밀번호가 섞일 수 있어 그대로 보여 주지 않는다.
ready() {
  save "$1.check" ok || { echo "$1: $STATE_DIR 에 쓸 수 없습니다."; return 1; }
  rm -f "$STATE_DIR/$1.check"
  compose config -q 2>/dev/null || { echo "$1: compose.yml, api.env, clerk.env 가운데 잘못된 파일이 있습니다."; return 1; }
}

switch_to() { save "$1.current" "$2" && compose up -d --no-deps --wait --wait-timeout 90 "$1"; }

restore() {
  local healthy
  healthy=$(value "$1.healthy")
  if [[ -z $healthy ]]; then
    echo "$1: 되돌릴 이전 버전이 없어 멈춥니다."
    compose stop "$1" || true
    rm -f "$STATE_DIR/$1.current"
    return 1
  fi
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
  API_IMAGE=$image docker compose run --rm -T --no-deps api "$@" < /dev/null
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
  local s=$1 tag="$IMAGE_PREFIX-$1:develop" healthy current new
  healthy=$(value "$s.healthy")
  current=$(value "$s.current")
  if [[ $current != "$healthy" || $(running "$s") != "$healthy" ]]; then
    ready "$s" || return 1
    if [[ -n $current && $current != "$healthy" ]]; then
      echo "$s: 지난 배포가 중간에 끊겼습니다: $current"
      mark_failed "$s" "$current"
    else
      echo "$s: 켜져 있어야 할 버전이 꺼져 있습니다."
    fi
    restore "$s" || [[ -z $healthy ]] || return 1
  fi

  docker pull -q "$tag" >/dev/null || { echo "$s: 이미지를 받지 못했습니다. 지금 버전을 그대로 둡니다."; return 1; }
  new=$(docker image inspect -f '{{range .RepoDigests}}{{println .}}{{end}}' "$tag" | awk -v p="$IMAGE_PREFIX-$s@" 'index($0, p) == 1 && !n++')
  [[ -n $new ]] || { echo "$s: 받은 이미지의 번호를 알 수 없습니다: $tag"; return 1; }
  if [[ $new == "$healthy" ]] || grep -qxF -- "$new" "$STATE_DIR/$s.failed" 2>/dev/null; then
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
  if switch_to "$s" "$new"; then
    if [[ -n $healthy ]]; then save "$s.previous" "$healthy" || return 1; fi
    save "$s.healthy" "$new" || { echo "$s: 켜졌지만 기록하지 못했습니다."; return 1; }
    echo "$s: 새 버전이 켜졌습니다."
    remove_old_images "$s" || echo "$s: 오래된 이미지를 정리하지 못했습니다."
  else
    echo "$s: 새 버전이 켜지지 않았습니다: $new"
    mark_failed "$s" "$new"
    restore "$s" || true
    return 1
  fi
}

rollback() {
  local s=$1 bad previous
  bad=$(value "$s.healthy")
  previous=$(value "$s.previous")
  [[ -n $previous ]] || { echo "$s: 돌아갈 이전 버전이 없습니다."; return 1; }
  ready "$s" || return 1
  mark_failed "$s" "$bad"
  if switch_to "$s" "$previous"; then
    save "$s.healthy" "$previous" || return 1
    rm -f "$STATE_DIR/$s.previous"
    echo "$s: $previous 버전으로 돌아갔습니다. 다음 새 버전부터 다시 자동으로 배포합니다."
  else
    echo "$s: 이전 버전이 켜지지 않았습니다: $previous"
    restore "$s" || true
    return 1
  fi
}

command=${1:-run}
if [[ $command != run && " web api clerk " != *" ${2:-} "* ]] || [[ ! $command =~ ^(run|rollback|retry|restart)$ ]]; then
  echo "사용법: $0 | $0 rollback web|api|clerk | $0 retry web|api|clerk | $0 restart web|api|clerk" >&2
  exit 2
fi

# 직접 실행하다 SSH가 끊겨도 바꾸던 것을 끝까지 마친다.
trap '' HUP
mkdir -p "$STATE_DIR"
exec 9> "$STATE_DIR/lock"
flock -w 300 9 || { echo "다른 배포가 끝나지 않았습니다." >&2; exit 1; }

case $command in
  rollback) rollback "$2" ;;
  retry) rm -f "$STATE_DIR/$2.failed"; echo "$2: 실패 기록을 지웠습니다. 다음 확인 때 다시 시도합니다." ;;
  restart) ready "$2" && restore "$2" ;;
  run)
    result=0
    for service in $SERVICES; do deploy "$service" || result=1; done
    exit "$result"
    ;;
esac
