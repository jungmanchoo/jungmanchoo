#!/usr/bin/env bash
# develop의 새 이미지를 받아 web과 api를 바꿔 켜고, 안 켜지면 이전 이미지로 되돌립니다.
# 사용법: deploy.sh | deploy.sh rollback web | deploy.sh retry web
set -euo pipefail

IMAGE_PREFIX=${IMAGE_PREFIX:-ghcr.io/jungmanchoo/jungmanchoo}
STATE_DIR=${STATE_DIR:-/srv/jungmanchoo/state}
SERVICES=${SERVICES:-web api}
COMPOSE_FILE=${COMPOSE_FILE:-$(dirname "$(readlink -f "$0")")/compose.yml}
export COMPOSE_FILE

# 서비스마다 파일 네 개를 둔다. 이미지는 항상 "저장소/이름@sha256:..." 전체로 적는다.
#   current: 켜려고 한 이미지, healthy: 정상으로 켜진 이미지, previous: 그 전 이미지, failed: 다시 시도하지 않을 이미지들
value() { cat "$STATE_DIR/$1" 2>/dev/null || true; }
save() { printf '%s\n' "$2" > "$STATE_DIR/$1.tmp" && mv "$STATE_DIR/$1.tmp" "$STATE_DIR/$1"; }
mark_failed() { printf '%s\n' "$2" >> "$STATE_DIR/$1.failed"; }

compose() { WEB_IMAGE=$(value web.current) API_IMAGE=$(value api.current) docker compose "$@"; }

switch_to() {
  save "$1.current" "$2" && compose up -d --no-deps --wait --wait-timeout 90 "$1"
}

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
    echo "$1: 이전 버전으로 되돌렸습니다: $healthy"
  else
    echo "$1: 되돌리기도 실패했습니다. 직접 확인해야 합니다: $healthy"
    return 1
  fi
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
  if [[ $current != "$healthy" ]]; then
    echo "$s: 지난 배포가 중간에 끊겼습니다: $current"
    [[ -z $current ]] || mark_failed "$s" "$current"
    restore "$s" || [[ -z $healthy ]] || return 1
  fi

  docker pull -q "$tag" >/dev/null || { echo "$s: 이미지를 받지 못했습니다. 지금 버전을 그대로 둡니다."; return 1; }
  new=$(docker image inspect -f '{{range .RepoDigests}}{{println .}}{{end}}' "$tag" | awk -v p="$IMAGE_PREFIX-$s@" 'index($0, p) == 1 && !n++')
  [[ -n $new ]] || { echo "$s: 받은 이미지의 번호를 알 수 없습니다: $tag"; return 1; }
  [[ $new != "$healthy" ]] || return 0
  if grep -qxF -- "$new" "$STATE_DIR/$s.failed" 2>/dev/null; then return 0; fi

  echo "$s: 새 버전을 켭니다: $new"
  # 태그가 다음 버전으로 옮겨 가도 이 이미지가 남도록 번호로 한 번 더 받는다.
  if docker pull -q "$new" >/dev/null && switch_to "$s" "$new"; then
    [[ -z $healthy ]] || save "$s.previous" "$healthy"
    save "$s.healthy" "$new"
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
  mark_failed "$s" "$bad"
  if switch_to "$s" "$previous"; then
    save "$s.healthy" "$previous"
    rm -f "$STATE_DIR/$s.previous"
    echo "$s: $previous 버전으로 돌아갔습니다. 다음 새 버전부터 다시 자동으로 배포합니다."
  else
    echo "$s: 이전 버전이 켜지지 않았습니다: $previous"
    restore "$s" || true
    return 1
  fi
}

command=${1:-run}
if [[ $command != run && " web api " != *" ${2:-} "* ]] || [[ ! $command =~ ^(run|rollback|retry)$ ]]; then
  echo "사용법: $0 | $0 rollback web|api | $0 retry web|api" >&2
  exit 2
fi

mkdir -p "$STATE_DIR"
exec 9> "$STATE_DIR/lock"
flock -w 300 9 || { echo "다른 배포가 끝나지 않았습니다." >&2; exit 1; }

case $command in
  rollback) rollback "$2" ;;
  retry) rm -f "$STATE_DIR/$2.failed"; echo "$2: 실패 기록을 지웠습니다. 다음 확인 때 다시 시도합니다." ;;
  run)
    result=0
    for service in $SERVICES; do deploy "$service" || result=1; done
    exit "$result"
    ;;
esac
