#!/usr/bin/env bash
# deploy.sh를 가짜 docker로 시험합니다. 사용법: bash deploy/deploy.test.sh
set -uo pipefail

here=$(dirname "$(readlink -f "$0")")
work=$(mktemp -d)
trap 'chmod -R u+w "$work"; rm -rf "$work"' EXIT
mkdir "$work/bin"
failures=0

# 가짜 docker. 상태는 $FAKE 폴더의 파일로 정한다.
#   latest-web: develop이 가리키는 번호, broken: 안 켜지는 이미지들, kill: 켜는 도중 배포를 죽일 이미지
#   offline: 저장소 끊김, offline-digest: 번호로 받을 때만 끊김, bad-config: 설정 파일이 잘못됨
cat > "$work/bin/docker" <<'FAKE_DOCKER'
#!/usr/bin/env bash
service_of() { sed -E 's/.*-(web|api)[:@-].*/\1/' <<< "$1"; }
case "$1 ${2:-}" in
  "pull -q") [[ ! -e $FAKE/offline ]] && { [[ $3 != *@* ]] || [[ ! -e $FAKE/offline-digest ]]; } ;;
  "image inspect") s=$(service_of "${*: -1}"); echo "other.example/x-$s@sha256:zzz"; echo "test/app-$s@sha256:$(cat "$FAKE/latest-$s")" ;;
  "image ls") cat "$FAKE/images" 2>/dev/null ;;
  "image rm") echo "$3" >> "$FAKE/removed" ;;
  "inspect -f")
    s=$(service_of "$4")
    if [[ $3 == *Health* ]]; then [[ ! -e $FAKE/running-$s ]] || cat "$FAKE/health-$s" 2>/dev/null || echo healthy; else cat "$FAKE/running-$s" 2>/dev/null; fi ;;
  "compose config") [[ ! -e $FAKE/bad-config ]] ;;
  "compose up")
    s=${*: -1}
    if [[ $s == web ]]; then image=$WEB_IMAGE; else image=$API_IMAGE; fi
    echo "$image" >> "$FAKE/started-$s"
    rm -f "$FAKE/running-$s" "$FAKE/health-$s"
    if grep -qxF "$image" "$FAKE/kill" 2>/dev/null; then kill -9 "$PPID"; exit 1; fi
    # 진짜 Docker처럼, 정상이 되지 못한 컨테이너도 켜진 채로 둔다.
    echo "$image" > "$FAKE/running-$s"
    if grep -qxF "$image" "$FAKE/broken" 2>/dev/null; then echo unhealthy > "$FAKE/health-$s"; exit 1; fi ;;
  "compose stop") rm -f "$FAKE/running-$3" ;;
  *) echo "fake docker: $*" >&2; exit 99 ;;
esac
FAKE_DOCKER
chmod +x "$work/bin/docker"

begin() {
  name=$1
  export FAKE="$work/fake" STATE_DIR="$work/state"
  rm -rf "$FAKE" "$STATE_DIR"; mkdir "$FAKE"
  echo 1 > "$FAKE/latest-web"; echo 1 > "$FAKE/latest-api"
}
run() { { PATH="$work/bin:$PATH" IMAGE_PREFIX=test/app bash "$here/deploy.sh" "$@" > "$work/out" 2>&1; } 2>/dev/null; code=$?; }
image() { echo "test/app-$1@sha256:$2"; }
expect() {
  if [[ $2 == "$3" ]]; then return; fi
  echo "FAIL $name: $1 = '$2', 기대한 값 '$3'"; sed 's/^/    /' "$work/out"; failures=$((failures + 1))
}
running() { cat "$FAKE/running-$1" 2>/dev/null; }
starts() { wc -l < "$FAKE/started-$1"; }
says() { grep -c -- "$1" "$work/out"; }

begin "첫 배포"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 1)"; expect api "$(running api)" "$(image api 1)"

begin "바뀐 것이 없으면 다시 켜지 않음"
run; run; expect code "$code" 0; expect starts "$(starts web)" 1; expect silent "$(wc -l < "$work/out")" 0

begin "새 버전으로 바꾸고 오래된 이미지만 지움"
run; echo 2 > "$FAKE/latest-web"
printf '%s\n' "$(image web 0)" "$(image web 1)" "$(image web 2)" "$(image api 1)" "postgres@sha256:9" > "$FAKE/images"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 2)"; expect api-starts "$(starts api)" 1
expect removed "$(cat "$FAKE/removed")" "$(image web 0)"

begin "안 켜지면 되돌리고 다시 시도하지 않음"
run; echo 2 > "$FAKE/latest-web"; image web 2 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 1)"
run; expect code-again "$code" 0; expect starts "$(starts web)" 3

begin "첫 배포가 실패하면 멈춤"
image web 1 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" ""; expect api "$(running api)" "$(image api 1)"
run; expect code-again "$code" 0; expect starts "$(starts web)" 1

begin "되돌리기도 실패하면 알리고 다음에 다시 시도함"
run; echo 2 > "$FAKE/latest-web"; { image web 1; image web 2; } > "$FAKE/broken"
run; expect code "$code" 1; expect message "$(says '되돌리기도 실패')" 1
run; expect still-failing "$code" 1
rm "$FAKE/broken"; echo 3 > "$FAKE/latest-web"; run; expect next-version "$(running web)" "$(image web 3)"; expect code-after "$code" 0

begin "켜는 도중 죽으면 다음 실행이 되돌림"
run; echo 2 > "$FAKE/latest-web"; image web 2 > "$FAKE/kill"
run; expect code "$code" 137; rm "$FAKE/kill"
run; expect code-again "$code" 0; expect web "$(running web)" "$(image web 1)"; expect message "$(says '중간에 끊겼습니다')" 1

begin "되돌리는 도중 죽어도 다음 실행이 다시 켬"
run; echo 2 > "$FAKE/latest-web"; image web 2 > "$FAKE/broken"; image web 1 > "$FAKE/kill"
run; expect code "$code" 137; rm "$FAKE/kill"; expect stopped "$(running web)" ""
run; expect web "$(running web)" "$(image web 1)"

begin "꺼져 있으면 정상 버전을 다시 켬"
run; rm "$FAKE/running-web"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 1)"

begin "첫 배포 도중 죽어도 다음 새 버전은 배포함"
image web 1 > "$FAKE/kill"; run; rm "$FAKE/kill"; echo 2 > "$FAKE/latest-web"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 2)"

begin "하나가 실패해도 다른 하나는 배포함"
run; echo 2 > "$FAKE/latest-web"; echo 2 > "$FAKE/latest-api"; image web 2 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 1)"; expect api "$(running api)" "$(image api 2)"

for problem in offline offline-digest bad-config; do
  begin "이미지 탓이 아닌 문제($problem)는 실패로 적지 않음"
  run; echo 2 > "$FAKE/latest-web"; touch "$FAKE/$problem"
  run; expect code "$code" 1; expect web "$(running web)" "$(image web 1)"; expect starts "$(starts web)" 1
  rm "$FAKE/$problem"; run; expect later "$(running web)" "$(image web 2)"
done

begin "상태를 저장할 수 없으면 바꾸지 않음"
run; echo 2 > "$FAKE/latest-web"; chmod u-w "$STATE_DIR"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 1)"
chmod u+w "$STATE_DIR"; run; expect later "$(running web)" "$(image web 2)"

begin "직접 되돌린 버전을 자동 배포가 덮어쓰지 않음"
run; echo 2 > "$FAKE/latest-web"; run; run rollback web
expect code "$code" 0; expect web "$(running web)" "$(image web 1)"
run; expect after-timer "$(running web)" "$(image web 1)"
run rollback web; expect second-rollback "$code" 1; expect web-kept "$(running web)" "$(image web 1)"
run retry web; run; expect after-retry "$(running web)" "$(image web 2)"

begin "restart는 지금 버전을 다시 켬"
run; run restart web; expect code "$code" 0; expect starts "$(starts web)" 2; expect web "$(running web)" "$(image web 1)"

begin "잘못된 명령을 거절함"
run rollback db; expect code "$code" 2; run remove web; expect code "$code" 2

if [[ $failures -gt 0 ]]; then echo "FAIL ${failures}개"; exit 1; fi
echo "PASS deploy.sh"
