#!/usr/bin/env bash
# deploy.sh를 가짜 docker로, compose.yml을 진짜 docker로, alert.sh를 가짜 curl로 시험합니다. 사용법: bash deploy/deploy.test.sh
set -uo pipefail

here=$(dirname "$(readlink -f "$0")")
work=$(mktemp -d)
trap 'chmod -R u+w "$work"; rm -rf "$work"' EXIT
mkdir "$work/bin" "$work/alert"
failures=0

# 가짜 docker. 상태는 $FAKE 폴더의 파일로 정한다.
#   latest-web: develop이 가리키는 번호, broken: 안 켜지는 이미지들
#   offline: 저장소 끊김, offline-digest: 번호로 받을 때만 끊김, bad-config: 설정 파일이 잘못됨
#   pending: 바꿀 표를 확인한 결과(pending.mjs의 끝 번호), bad-table: 표 바꾸기 실패, bad-backup: 백업 실패
#   steps: 표와 백업과 api를 켠 순서, events: 컨테이너와 앞단에 한 일의 순서
#   box/이름: 있는 컨테이너와 그 이미지, sick/이름: 정상이 아닌 컨테이너, dead/이름: 꺼졌지만 지워지지 않은 컨테이너
#   booting/이름: 켜지는 중이라고 답할 횟수
#   loaded/web: 앞단의 nginx가 지금 요청을 보내는 컨테이너. deploy.sh가 파일을 고쳐도 다시 읽기 전에는 그대로다.
#   workers: 다음에 보일 nginx 프로세스의 목록을 한 줄씩. 다시 읽은 직후에는 옛 프로세스가 평소처럼 보인다. shown: 마지막으로 보인 목록
#   bad-front: nginx -t 실패, no-reload: 신호를 받고도 다시 읽지 않음, blind: 다시 읽은 뒤 목록을 못 봄, stuck: 옛 프로세스가 끝나지 않음
#   kill: 배포를 죽일 때와 이미지. up 이미지, reload(다시 읽기 전), reloaded(다시 읽은 뒤), stop, rm
#   broke: 요청을 받는 컨테이너나 하던 요청이 있는 컨테이너를 꺼서 손님이 끊긴 일. 모든 테스트에서 비어 있어야 한다.
#   warmed: 요청을 넘기기 전에 불러 둔 컨테이너와 그때 손님이 가던 컨테이너, cold: 그 물음에 답하지 못함
#   published: 올라가 있는 이미지의 정보, pushed: 올린 이미지, bad-push: 올리기 실패
cat > "$work/bin/docker" <<'FAKE_DOCKER'
#!/usr/bin/env bash
service_of() { sed -E 's/.*-(web|api|clerk|body-3d)[:@-].*/\1/' <<< "$1"; }
die_at() { if [[ -e $FAKE/kill && $(< "$FAKE/kill") == "$1" ]]; then kill -9 "$PPID"; exit 1; fi; }
load() { for s in web api clerk body-3d; do line=$(< "$STATE_DIR/front/$s.conf"); line=${line##* }; echo "${line%%:*}" > "$FAKE/loaded/$s"; done; }
# 요청을 받는 컨테이너를 끄거나, 옛 프로세스가 모두 끝난 것을 보지 않고 끄는지 본다.
check_stop() {
  grep -qxF "$1" "$FAKE"/loaded/* 2>/dev/null && [[ -e $FAKE/box/$1 && ! -e $FAKE/sick/$1 && ! -e $FAKE/dead/$1 ]] && echo "요청을 받는 $1 을 끔" >> "$FAKE/broke"
  [[ ! -e $FAKE/shown || $(< "$FAKE/shown") == "$(tail -1 "$FAKE/workers")" || -e $FAKE/stuck ]] || echo "하던 요청이 남은 $1 을 끔" >> "$FAKE/broke"
}
case "$1 ${2:-}" in
  "pull -q") [[ ! -e $FAKE/offline ]] && { [[ $3 != *@* ]] || [[ ! -e $FAKE/offline-digest ]]; } ;;
  "image inspect") s=$(service_of "${*: -1}"); echo "other.example/x-$s@sha256:zzz"; echo "test/app-$s@sha256:$(cat "$FAKE/latest-$s")" ;;
  "image ls") cat "$FAKE/images" 2>/dev/null ;;
  "image rm") echo "$3" >> "$FAKE/removed" ;;
  "inspect -f")
    [[ -n $4 && -e $FAKE/box/$4 ]] || exit 1
    case $3 in
      *Health*)
        if [[ -e $FAKE/booting/$4 ]]; then
          left=$(< "$FAKE/booting/$4"); if [[ $left -gt 1 ]]; then echo $((left - 1)) > "$FAKE/booting/$4"; else rm "$FAKE/booting/$4"; fi
          echo starting
        elif [[ -e $FAKE/dead/$4 ]]; then echo; elif [[ -e $FAKE/sick/$4 ]]; then echo unhealthy; else echo healthy; fi ;;
      *Running*Image*) if [[ -e $FAKE/dead/$4 ]]; then echo; else cat "$FAKE/box/$4"; fi ;;
      *Image*) cat "$FAKE/box/$4" ;;
      *) if [[ -e $FAKE/dead/$4 ]]; then echo false; else echo true; fi ;;
    esac ;;
  "compose config") echo "$COMPOSE_FILE" > "$FAKE/compose-file"; [[ ! -e $FAKE/bad-config ]] ;;
  "compose run")
    case "$*" in
      *" api-a node prisma/pending.mjs") echo "check $API_IMAGE" >> "$FAKE/steps"; exit "$(cat "$FAKE/pending" 2>/dev/null || echo 0)" ;;
      *" api-a node_modules/.bin/prisma migrate deploy") echo "tables $API_IMAGE" >> "$FAKE/steps"; [[ ! -e $FAKE/bad-table ]] || exit 1; rm -f "$FAKE/pending" ;;
      *) echo "fake docker: $*" >&2; exit 99 ;;
    esac ;;
  "compose up")
    name=jungmanchoo-${*: -1}-1
    echo "up ${*: -1}" >> "$FAKE/events"
    if [[ $name == jungmanchoo-front-1 ]]; then
      [[ ! -e $FAKE/no-front ]] || exit 1
      echo nginx > "$FAKE/box/$name"; rm -f "$FAKE/dead/$name" "$FAKE/shown"; echo "10 11" > "$FAKE/workers"; load; exit
    fi
    case ${*: -1} in web-*) s=web image=$WEB_IMAGE ;; api-*) s=api image=$API_IMAGE ;; clerk-*) s=clerk image=$CLERK_IMAGE ;; body-3d-*) s=body-3d image=$BODY_IMAGE ;; *) echo "fake docker: $*" >&2; exit 99 ;; esac
    [[ $s != api ]] || echo "up $image" >> "$FAKE/steps"
    echo "$image" >> "$FAKE/started-$s"
    [[ ! -e $FAKE/box/$name ]] || check_stop "$name"
    # 켜는 도중에 죽으면 정상이 되지 못한 컨테이너가 남는다.
    rm -f "$FAKE/dead/$name"; echo "$image" > "$FAKE/box/$name"; touch "$FAKE/sick/$name"
    die_at "up $image"
    if grep -qxF "$image" "$FAKE/broken" 2>/dev/null; then exit 1; fi
    rm "$FAKE/sick/$name" ;;
  "exec jungmanchoo-front-1")
    [[ -e $FAKE/box/jungmanchoo-front-1 && ! -e $FAKE/dead/jungmanchoo-front-1 ]] || exit 1
    case "$*" in
      *" nginx -t") [[ ! -e $FAKE/bad-front ]] ;;
      *" nginx -s reload")
        die_at reload
        echo reload >> "$FAKE/events"
        [[ ! -e $FAKE/no-reload ]] || exit 0
        load
        last=$(tail -1 "$FAKE/workers"); first=$((${last%% *} + 2)); new="$first $((first + 1))"
        old=$(cat "$FAKE/shown" 2>/dev/null || echo "$last")
        printf '%s\n' "$old" "$old $new" "$new" > "$FAKE/workers"
        [[ ! -e $FAKE/blind ]] || touch "$FAKE/blinded"
        die_at reloaded ;;
    esac ;;
  "exec jungmanchoo-api-"*) echo "$2 $(< "$FAKE/loaded/api")" >> "$FAKE/warmed"; [[ ! -e $FAKE/cold ]] ;;
  "top jungmanchoo-front-1")
    [[ -e $FAKE/box/jungmanchoo-front-1 && ! -e $FAKE/dead/jungmanchoo-front-1 && ! -e $FAKE/blinded ]] || exit 1
    echo "PID COMMAND"; echo "9 nginx: master process nginx"
    mapfile -t lines < "$FAKE/workers"
    echo "${lines[0]}" > "$FAKE/shown"
    for pid in ${lines[0]}; do echo "$pid nginx: worker process"; done
    if [[ ${#lines[@]} -gt 2 || (${#lines[@]} == 2 && ! -e $FAKE/stuck) ]]; then printf '%s\n' "${lines[@]:1}" > "$FAKE/workers"; fi ;;
  "stop "*) die_at stop; echo "stop ${2#jungmanchoo-}" >> "$FAKE/events"; [[ ! -e $FAKE/box/$2 ]] || check_stop "$2" ;;
  "rm "*) rm -f "$FAKE/box/$2" "$FAKE/sick/$2" "$FAKE/dead/$2"; die_at rm ;;
  "buildx imagetools") [[ ! -e $FAKE/offline ]] && cat "$FAKE/published" 2>/dev/null ;;
  "push --all-tags") echo "$3" >> "$FAKE/pushed"; [[ ! -e $FAKE/bad-push ]] ;;
  *) echo "fake docker: $*" >&2; exit 99 ;;
esac
FAKE_DOCKER
# 가짜 sleep. 앞단을 기다리는 시간을 없앤다.
printf '#!/bin/sh\n' > "$work/bin/sleep"
# 가짜 curl. 배포가 끝날 때 앞단을 거쳐 서비스에 묻는 것에 답한다. 켜져 있는 컨테이너라도 silent-이름이 있으면 답하지 않는다.
cat > "$work/bin/curl" <<'FAKE_CURL'
#!/usr/bin/env bash
case ${*: -1} in
  http://127.0.0.1:301/) s=web ;; http://127.0.0.1:401/health) s=api ;; http://127.0.0.1:501/health) s=clerk ;; http://127.0.0.1:801/health) s=body-3d ;;
  *) echo "fake curl: $*" >&2; exit 99 ;;
esac
box=$(cat "$FAKE/loaded/$s" 2>/dev/null)
[[ -n $box && -e $FAKE/box/$box && ! -e $FAKE/sick/$box && ! -e $FAKE/dead/$box && ! -e $FAKE/silent-$s ]] || exit 22
FAKE_CURL
chmod +x "$work/bin/curl"
cat > "$work/backup.sh" <<'FAKE_BACKUP'
#!/usr/bin/env bash
echo backup >> "$FAKE/steps"
[[ ! -e $FAKE/bad-backup ]]
FAKE_BACKUP
chmod +x "$work/bin/docker" "$work/bin/sleep" "$work/backup.sh"
export BACKUP="$work/backup.sh"

begin() {
  unbroken
  name=$1
  export FAKE="$work/fake" STATE_DIR="$work/state"
  rm -rf "$FAKE" "$STATE_DIR"; mkdir "$FAKE" "$FAKE/box" "$FAKE/sick" "$FAKE/dead" "$FAKE/booting" "$FAKE/loaded"
  for s in web api clerk body-3d; do echo 1 > "$FAKE/latest-$s"; done
}
# 앞의 실행이 다시 읽기를 시키고 죽었어도, 다음 실행 때는 새 프로세스가 떠 있다. 옛 프로세스는 하던 요청 때문에 남아 있을 수 있다.
run() { [[ ! -e $FAKE/workers || $(wc -l < "$FAKE/workers") -le 2 ]] || sed -i 1d "$FAKE/workers"; { PATH="$work/bin:$PATH" IMAGE_PREFIX=test/app bash "$here/deploy.sh" "$@" > "$work/out" 2>&1; } 2>/dev/null; code=$?; }
image() { echo "test/app-$1@sha256:$2"; }
expect() {
  if [[ $2 == "$3" ]]; then return; fi
  echo "FAIL $name: $1 = '$2', 기대한 값 '$3'"; sed 's/^/    /' "$work/out"; failures=$((failures + 1))
}
# 앞의 테스트에서 손님이 끊긴 일이 없었는지 본다.
unbroken() { [[ -z ${FAKE:-} ]] || expect broke "$(cat "$FAKE/broke" 2>/dev/null)" ""; }
# 손님의 요청이 가는 컨테이너와 그 이미지
serving() { cat "$FAKE/loaded/$1" 2>/dev/null; }
running() { local box; box=$(serving "$1"); [[ -z $box || -e $FAKE/sick/$box || -e $FAKE/dead/$box ]] || cat "$FAKE/box/$box" 2>/dev/null; }
crash() { touch "$FAKE/dead/$(serving "$1")"; }
copies() { find "$FAKE/box" -name "jungmanchoo-$1-*" | wc -l; }
state() { cat "$STATE_DIR/$1" 2>/dev/null; }
starts() { wc -l < "$FAKE/started-$1"; }
says() { grep -c -- "$1" "$work/out"; }
# 첫 배포를 마치고 새 api를 올린 상태. 그 뒤의 순서만 본다.
new_api() { run; rm "$FAKE/steps"; echo 2 > "$FAKE/latest-api"; }
steps() { sed -E 's/test\/app-api@sha256://' "$FAKE/steps" 2>/dev/null | paste -sd, -; }

begin "첫 배포"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 1)"; expect api "$(running api)" "$(image api 1)"; expect clerk "$(running clerk)" "$(image clerk 1)"; expect body-3d "$(running body-3d)" "$(image body-3d 1)"

begin "바뀐 것이 없으면 다시 켜지 않음"
run; run; expect code "$code" 0; expect starts "$(starts web)" 1; expect silent "$(wc -l < "$work/out")" 0

fails() { grep '^FAIL ' "$work/out" | sed 's/.*서비스: *//' | paste -sd,; }
begin "Docker는 켜져 있다고 해도 답하지 않으면 FAIL을 한 줄 남기고, 끝난 상태는 그대로 둠"
run; touch "$FAKE/silent-web"; run; expect code "$code" 0; expect web "$(fails)" web
# 앞단이 계속 죽었다 켜지면 셋 다 답하지 않는다.
touch "$FAKE/silent-api" "$FAKE/silent-clerk"; run; expect all "$(fails)" "web api clerk"
rm "$FAKE/silent-web" "$FAKE/silent-api"; SERVICES="web api" run; expect turned-off "$(fails)" ""
run restart web; expect by-hand "$(fails)" ""

begin "배포하지 못하면 모두 답해도 FAIL을 남김"
run; touch "$FAKE/offline"; run; expect code "$code" 1; expect offline "$(fails)" 없음
rm "$FAKE/offline"; printf '#!/bin/sh\nexit 1\n' > "$work/bin/flock"; chmod +x "$work/bin/flock"
run; rm "$work/bin/flock"; expect locked-code "$code" 1; expect locked "$(fails)" 없음

begin "새 버전으로 바꾸고 오래된 이미지만 지움"
run; echo 2 > "$FAKE/latest-web"
printf '%s\n' "$(image web 0)" "$(image web 1)" "$(image web 2)" "$(image api 1)" "postgres@sha256:9" > "$FAKE/images"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 2)"; expect api-starts "$(starts api)" 1
expect removed "$(cat "$FAKE/removed")" "$(image web 0)"

begin "안 켜지면 되돌리고 다시 시도하지 않음"
run; echo 2 > "$FAKE/latest-web"; image web 2 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 1)"
expect copies "$(copies web)" 1; expect current "$(state web.current)" "$(image web 1)"
# 옛 버전이 계속 켜져 있어서 다시 켜지 않는다. 켠 것은 1과 2 한 번씩이다.
run; expect code-again "$code" 0; expect starts "$(starts web)" 2; expect says-skipped "$(says '^web: 실패한 새 버전을 건너뜁니다')" 1; expect others "$(wc -l < "$work/out")" 1

begin "첫 배포가 실패하면 멈춤"
image web 1 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" ""; expect api "$(running api)" "$(image api 1)"
run; expect code-again "$code" 0; expect starts "$(starts web)" 1

begin "꺼진 버전이 다시 켜지지도 않으면 알리고 다음에 다시 시도함"
run; echo 2 > "$FAKE/latest-web"; { image web 1; image web 2; } > "$FAKE/broken"; crash web
run; expect code "$code" 1; expect message "$(says '되돌리기도 실패')" 1
run; expect still-failing "$code" 1
rm "$FAKE/broken"; echo 3 > "$FAKE/latest-web"; run; expect next-version "$(running web)" "$(image web 3)"; expect code-after "$code" 0

begin "켜는 도중 죽으면 옛 버전이 계속 답하고, 다음 실행이 정리함"
run; echo 2 > "$FAKE/latest-web"; echo "up $(image web 2)" > "$FAKE/kill"
run; expect code "$code" 137; expect still-serving "$(running web)" "$(image web 1)"; rm "$FAKE/kill"
run; expect code-again "$code" 0; expect web "$(running web)" "$(image web 1)"; expect copies "$(copies web)" 1; expect message "$(says '중간에 끊겼습니다')" 1

begin "꺼진 버전을 다시 켜는 도중 죽어도 다음 실행이 다시 켬"
run; crash web; echo "up $(image web 1)" > "$FAKE/kill"
run; expect code "$code" 137; rm "$FAKE/kill"; expect stopped "$(running web)" ""
run; expect web "$(running web)" "$(image web 1)"; expect copies "$(copies web)" 1

begin "꺼져 있으면 정상 버전을 다시 켬"
run; crash web
run; expect code "$code" 0; expect web "$(running web)" "$(image web 1)"

begin "첫 배포 도중 죽어도 다음 새 버전은 배포함"
echo "up $(image web 1)" > "$FAKE/kill"; run; rm "$FAKE/kill"; echo 2 > "$FAKE/latest-web"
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

begin "표가 그대로면 백업하지 않고 새 api를 켬"
new_api; run; expect code "$code" 0; expect steps "$(steps)" "check 2,up 2"
run; echo 2 > "$FAKE/latest-web"; run; expect only-new-api "$(steps)" "check 2,up 2"

begin "표가 바뀌면 백업하고 표를 바꾼 뒤 새 api를 켬"
new_api; echo 10 > "$FAKE/pending"
run; expect code "$code" 0; expect steps "$(steps)" "check 2,backup,tables 2,up 2"; expect api "$(running api)" "$(image api 2)"

begin "값이 사라질 수 있는 표 변경은 사람에게 맡기고, 직접 반영한 뒤 retry로 켬"
new_api; echo 11 > "$FAKE/pending"; echo 2 > "$FAKE/latest-clerk"
run; expect code "$code" 1; expect steps "$(steps)" "check 2"; expect api "$(running api)" "$(image api 1)"; expect clerk "$(running clerk)" "$(image clerk 2)"; expect message "$(says 'retry api')" 1
run; expect waits "$(steps)" "check 2"
rm "$FAKE/pending"; run retry api; run; expect after-retry "$(running api)" "$(image api 2)"

begin "표를 확인하지 못하면 켜지 않고 다음에 다시 확인함"
new_api; echo 1 > "$FAKE/pending"
run; expect code "$code" 1; expect steps "$(steps)" "check 2"; expect api "$(running api)" "$(image api 1)"
rm "$FAKE/pending"; run; expect later "$(running api)" "$(image api 2)"

begin "백업하지 못하면 표를 바꾸지 않고 다음에 다시 함"
new_api; echo 10 > "$FAKE/pending"; touch "$FAKE/bad-backup"
run; expect code "$code" 1; expect steps "$(steps)" "check 2,backup"; expect api "$(running api)" "$(image api 1)"
rm "$FAKE/bad-backup"; run; expect later "$(running api)" "$(image api 2)"

begin "표를 바꾸지 못하면 지금 api를 그대로 두고 다시 시도하지 않음"
new_api; echo 10 > "$FAKE/pending"; touch "$FAKE/bad-table"
run; expect code "$code" 1; expect steps "$(steps)" "check 2,backup,tables 2"; expect api "$(running api)" "$(image api 1)"
run; expect waits "$(steps)" "check 2,backup,tables 2"

begin "되돌릴 때는 표를 건드리지 않음"
new_api; run; rm "$FAKE/steps"; run rollback api; expect code "$code" 0; expect steps "$(steps)" "up 1"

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

begin "새 api에 상품을 한 번 물어 준비시킨 뒤에 요청을 넘김"
new_api; rm -f "$FAKE/warmed"
run; expect code "$code" 0; expect warmed "$(cat "$FAKE/warmed" 2>/dev/null)" "jungmanchoo-api-b-1 jungmanchoo-api-a-1"; expect serving "$(serving api)" jungmanchoo-api-b-1
echo 3 > "$FAKE/latest-api"; touch "$FAKE/cold"
run; expect cold-code "$code" 0; expect cold "$(running api)" "$(image api 3)"; expect message "$(says '^api: 새 버전이 상품을 답하지 못했지만')" 1

# 여기부터는 바꿔 켜는 순서만 보므로 web 하나로 시험한다.
export SERVICES=web
events() { paste -sd, "$FAKE/events"; }
# web 2를 새로 올린 상태. events에는 그 뒤의 일만 남긴다.
new_web() { run; rm "$FAKE/events"; echo 2 > "$FAKE/latest-web"; }

begin "새것을 켜고, 요청을 넘기고, 옛 프로세스가 끝난 뒤에 옛것을 끔"
new_web; run; expect code "$code" 0; expect events "$(events)" "up web-b,reload,stop web-a-1"; expect copies "$(copies web)" 1
rm "$FAKE/events"; run restart web; expect next-slot "$(events)" "up web-a,reload,stop web-b-1"

begin "안 켜지는 새 버전은 요청을 넘기지 않음"
new_web; image web 2 > "$FAKE/broken"; run; expect events "$(events)" "up web-b,stop web-b-1"

begin "하던 요청이 끝나지 않으면 75초까지만 기다림"
new_web; touch "$FAKE/stuck"; run; expect code "$code" 0; expect web "$(running web)" "$(image web 2)"; expect copies "$(copies web)" 1; expect message "$(says '75초')" 1

for problem in no-reload blind; do
  begin "요청이 넘어간 것을 확인하지 못하면($problem) 둘 다 켜 두고 다음에 다시 함"
  new_web; touch "$FAKE/$problem"
  run; expect code "$code" 1; expect copies "$(copies web)" 2; expect served "$([[ -n $(running web) ]] && echo yes)" yes; expect current "$(state web.current)" "$(image web 1)"
  run; expect again "$code" 1; expect copies-again "$(copies web)" 2; expect not-failed "$(state web.failed)" ""
  rm -f "$FAKE/$problem" "$FAKE/blinded"
  run; expect later "$code" 0; expect web "$(running web)" "$(image web 2)"; expect one "$(copies web)" 1; expect never-failed "$(state web.failed)" ""
done

begin "앞단의 설정이 잘못되면 켜지 않고, 실패로 적지 않음"
new_web; touch "$FAKE/bad-front"
run; expect code "$code" 1; expect starts "$(starts web)" 1; expect not-failed "$(state web.failed)" ""; expect message "$(says '^web: 앞단')" 1
rm "$FAKE/bad-front"; run; expect later "$(running web)" "$(image web 2)"

begin "앞단이 꺼져 있으면 켜고, 안 켜지면 배포를 멈춤"
new_web; touch "$FAKE/dead/jungmanchoo-front-1" "$FAKE/no-front"
run; expect code "$code" 1; expect starts "$(starts web)" 1; expect message "$(says '^web: 앞단')" 2
rm "$FAKE/no-front"; run; expect later "$code" 0; expect web "$(running web)" "$(image web 2)"

begin "돌아가다가 요청을 넘기지 못하면 다시 실행할 수 있음"
new_web; run; touch "$FAKE/no-reload"
run rollback web; expect code "$code" 1; expect web "$(running web)" "$(image web 2)"; expect previous "$(state web.previous)" "$(image web 1)"; expect message "$(says '다시 실행하세요')" 1
rm "$FAKE/no-reload"; run rollback web; expect again "$code" 0; expect web "$(running web)" "$(image web 1)"; expect one "$(copies web)" 1

begin "지금 버전이 죽었고 다시 켜지지도 않으면 rollback은 바로 이전 버전을 켬"
new_web; run; crash web; image web 2 > "$FAKE/broken"; rm "$FAKE/started-web"
run rollback web; expect code "$code" 0; expect web "$(running web)" "$(image web 1)"; expect started "$(cat "$FAKE/started-web")" "$(image web 1)"

begin "답하던 컨테이너가 죽고 다른 것이 정상이면 먼저 넘긴 뒤에 정리함"
new_web; echo reloaded > "$FAKE/kill"; run; expect code "$code" 137; rm "$FAKE/kill"; crash web
run; expect web "$([[ -n $(running web) ]] && echo yes)" yes; expect copies "$(copies web)" 1; expect events "$(events)" "up web-b,reload,reload,stop web-b-1"

begin "돌아가지 못한 뒤에 올라온 새 버전에서도 바로 앞 버전으로 돌아갈 수 있음"
new_web; run; image web 1 > "$FAKE/broken"
run rollback web; expect code "$code" 1; expect web "$(running web)" "$(image web 2)"
echo 3 > "$FAKE/latest-web"; run; expect web-3 "$(running web)" "$(image web 3)"; expect previous "$(state web.previous)" "$(image web 2)"
run rollback web; expect again "$code" 0; expect web-2 "$(running web)" "$(image web 2)"

begin "끊겼다가 다시 돌아간 버전도 다음 버전의 이전 버전으로 남음"
new_web; run; echo "up $(image web 1)" > "$FAKE/kill"; run rollback web; rm "$FAKE/kill"; run rollback web; expect web "$(running web)" "$(image web 1)"
echo 3 > "$FAKE/latest-web"; run; expect web-3 "$(running web)" "$(image web 3)"; expect previous "$(state web.previous)" "$(image web 1)"

for problem in no-reload kill; do
  begin "새 버전을 넘기다 말았을 때($problem) rollback은 그 버전만 버림"
  new_web; run; echo 3 > "$FAKE/latest-web"; echo "up $(image web 3)" > "$FAKE/$problem"; run; rm "$FAKE/$problem"; expect copies "$(copies web)" 2
  run rollback web; expect code "$code" 0; expect web "$(running web)" "$(image web 2)"; expect previous "$(state web.previous)" "$(image web 1)"; expect one "$(copies web)" 1
  run; expect stays "$(running web)" "$(image web 2)"; expect message "$(says '실패한 새 버전을 건너뜁니다')" 1
done

begin "넘기다 만 새 버전만 살아남으면 그 버전을 정상으로 적고 다음 버전도 배포함"
new_web; touch "$FAKE/no-reload"; run; rm "$FAKE/no-reload"; crash web; image web 1 > "$FAKE/broken"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 2)"; expect healthy "$(state web.healthy)" "$(image web 2)"
echo 3 > "$FAKE/latest-web"; run; expect next "$(running web)" "$(image web 3)"

# 임시 파일의 자리에 폴더를 두면 파일을 쓰지 못한다.
begin "디스크가 차서 요청을 넘기지 못하면 이미지를 실패로 적지 않고 다시 시도함"
new_web; mkdir "$STATE_DIR/front/web.conf.tmp"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 1)"
rmdir "$STATE_DIR/front/web.conf.tmp"
run; expect later "$code" 0; expect web-2 "$(running web)" "$(image web 2)"; expect never-failed "$(state web.failed)" ""; expect one "$(copies web)" 1

begin "다음 실행 때도 디스크가 차 있으면 둘 다 켜 두고, 자리가 나면 다시 시도함"
new_web; mkdir "$STATE_DIR/front/web.conf.tmp"; run; mkdir "$STATE_DIR/web.current.tmp"
run; expect code "$code" 1; expect both "$(copies web)" 2; expect message "$(says '^web: .*쓸 수 없')" 1
rmdir "$STATE_DIR/front/web.conf.tmp" "$STATE_DIR/web.current.tmp"
run; expect later "$code" 0; expect web "$(running web)" "$(image web 2)"; expect never-failed "$(state web.failed)" ""

begin "앞단이 고장 난 동안의 rollback은 다시 실행하라고 알림"
new_web; run; echo 3 > "$FAKE/latest-web"; touch "$FAKE/no-reload"; run
run rollback web; expect code "$code" 1; expect message "$(says '다시 실행하세요')" 1
rm "$FAKE/no-reload"; run rollback web; expect again "$code" 0; expect web "$(running web)" "$(image web 2)"

begin "둘 다 켜지는 중이면 어느 쪽이 답하는지 보고 정리함"
new_web; echo stop > "$FAKE/kill"; run; rm "$FAKE/kill"; expect copies "$(copies web)" 2
for box in web-a web-b; do echo 3 > "$FAKE/booting/jungmanchoo-$box-1"; done; touch "$FAKE/sick/jungmanchoo-web-b-1"
run; expect web "$(running web)" "$(image web 1)"; expect one "$(copies web)" 1

begin "답하던 새 버전이 늦게 켜져도 기다려서 배포를 마침"
new_web; echo stop > "$FAKE/kill"; run; rm "$FAKE/kill"
echo 3 > "$FAKE/booting/jungmanchoo-web-b-1"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 2)"; expect healthy "$(state web.healthy)" "$(image web 2)"; expect not-failed "$(state web.failed)" ""

# 죽이는 때마다, 죽은 직후에도 손님에게 답하고 다음 실행이 하나로 맞추는지 본다.
for at in "up $(image web 2)" reload reloaded stop rm; do
  begin "배포가 '$at'에서 죽어도 이어서 마침"
  new_web; echo "$at" > "$FAKE/kill"; run; expect code "$code" 137; expect served "$([[ -n $(running web) ]] && echo yes)" yes; rm "$FAKE/kill"
  run; expect code-again "$code" 0; expect copies "$(copies web)" 1
  if [[ $at == up* ]]; then want=1; else want=2; fi
  expect web "$(running web)" "$(image web "$want")"; expect healthy "$(state web.healthy)" "$(image web "$want")"
  if [[ $want == 2 ]]; then expect previous "$(state web.previous)" "$(image web 1)"; expect not-failed "$(state web.failed)" ""; fi
done
for at in "up $(image web 1)" reload reloaded stop rm; do
  begin "restart가 '$at'에서 죽어도 이어서 마침"
  run; echo "$at" > "$FAKE/kill"; run restart web; expect code "$code" 137; expect served "$(running web)" "$(image web 1)"; rm "$FAKE/kill"
  run; expect code-again "$code" 0; expect copies "$(copies web)" 1; expect web "$(running web)" "$(image web 1)"; expect not-failed "$(state web.failed)" ""

  begin "rollback이 '$at'에서 죽어도 이어서 마침"
  new_web; run; echo "$at" > "$FAKE/kill"; run rollback web; expect code "$code" 137; expect served "$([[ -n $(running web) ]] && echo yes)" yes; rm "$FAKE/kill"
  run; expect code-again "$code" 0; expect copies "$(copies web)" 1
  if [[ $at == up* ]]; then run rollback web; fi
  expect web "$(running web)" "$(image web 1)"; expect healthy "$(state web.healthy)" "$(image web 1)"; expect previous "$(state web.previous)" ""
  run; expect after-timer "$(running web)" "$(image web 1)"
done

unset SERVICES

# 앞단이 없던 때의 컨테이너와 기록 옆에서 처음 실행한다.
begin "앞단이 없던 서버에서는 앞단이 지금 컨테이너를 가리키며 켜지고, 하나씩 옮겨 감"
mkdir -p "$STATE_DIR"
for s in web api clerk; do image $s 1 > "$FAKE/box/jungmanchoo-$s-1"; image $s 1 > "$STATE_DIR/$s.healthy"; image $s 1 > "$STATE_DIR/$s.current"; done
SERVICES=' ' run; expect code "$code" 0; expect events "$(events)" "up front"; expect serving "$(serving web),$(serving api),$(serving clerk)" "jungmanchoo-web-1,jungmanchoo-api-1,jungmanchoo-clerk-1"
run restart web; expect moved "$(events)" "up front,up web-a,reload,stop web-1"; expect web "$(running web)" "$(image web 1)"; expect copies "$(copies web)" 1; expect api "$(serving api)" jungmanchoo-api-1
run; expect code-after "$code" 0; expect starts "$(starts web)" 1

begin "껄룩이가 안 켜지면 껄룩이만 되돌림"
run; for s in web clerk; do echo 2 > "$FAKE/latest-$s"; done; image clerk 2 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 2)"; expect clerk "$(running clerk)" "$(image clerk 1)"
echo 3 > "$FAKE/latest-clerk"; run; run rollback clerk; expect rollback "$(running clerk)" "$(image clerk 1)"

begin "체형 서버의 새 버전이 안 켜지면 옛 버전이 계속 답하고, 되돌릴 수 있음"
run; for s in web body-3d; do echo 2 > "$FAKE/latest-$s"; done; image body-3d 2 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 2)"; expect body-3d "$(running body-3d)" "$(image body-3d 1)"; expect copies "$(copies body-3d)" 1
echo 3 > "$FAKE/latest-body-3d"; run; expect new "$(running body-3d)" "$(image body-3d 3)"; run rollback body-3d; expect rollback "$(running body-3d)" "$(image body-3d 1)"

begin "처음부터 안 켜진 껄룩이는 retry로만 다시 켬"
image clerk 1 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 1)"; expect clerk "$(running clerk)" ""
echo 2 > "$FAKE/latest-web"; run; expect web-updates "$(running web)" "$(image web 2)"; expect starts "$(starts clerk)" 1
rm "$FAKE/broken"; run restart clerk; expect restart "$code" 1; run; expect still-off "$(running clerk)" ""
run retry clerk; run; expect code-after "$code" 0; expect clerk-after "$(running clerk)" "$(image clerk 1)"

begin "껄룩이만 꺼 두어도 web은 배포하고, 다시 켤 수 있음"
run; crash clerk; echo 2 > "$FAKE/latest-web"
SERVICES="web api" run; expect code "$code" 0; expect web "$(running web)" "$(image web 2)"; expect clerk "$(running clerk)" ""
run; expect clerk-back "$(running clerk)" "$(image clerk 1)"

begin "clerk.env가 없어도 되지만 잘못 적히면 거절함"
touch "$work/api.env"; echo 'LLM_API_KEY = x' > "$work/clerk.env"
config() { API_ENV_FILE="$work/api.env" CLERK_ENV_FILE=$1 docker compose -f "$here/compose.yml" config -q > "$work/out" 2>&1; echo $?; }
expect missing "$(config "$work/none.env")" 0; expect malformed "$(config "$work/clerk.env")" 1

push() { PATH="$work/bin:$PATH" bash "$here/push.sh" test/app-api "$1" > "$work/out" 2>&1; code=$?; }
pushed() { cat "$FAKE/pushed" 2>/dev/null; }
label() { printf '{"config":{"Labels":{"org.opencontainers.image.source":"x"%s}}}' "${1:+,\"jungmanchoo.tree\":\"$1\"}"; }

begin "폴더의 내용이 올라가 있는 이미지와 같으면 올리지 않음"
label aaa > "$FAKE/published"; push aaa; expect code "$code" 0; expect pushed "$(pushed)" ""; expect message "$(says '그대로라 올리지 않습니다')" 1
printf '{"linux/amd64":%s}' "$(label aaa)" > "$FAKE/published"; push aaa; expect platforms "$(pushed)" ""

begin "폴더의 내용이 다르면 올림"
label aaa > "$FAKE/published"; push bbb; expect code "$code" 0; expect pushed "$(pushed)" test/app-api

begin "올라가 있는 이미지에 표시가 없으면 올림"
label > "$FAKE/published"; push aaa; expect code "$code" 0; expect pushed "$(pushed)" test/app-api

begin "올라가 있는 이미지가 없거나 읽지 못하면 올림"
push aaa; expect code "$code" 0; expect none "$(pushed)" test/app-api
label aaa > "$FAKE/published"; touch "$FAKE/offline"; push aaa; expect offline "$(pushed | wc -l)" 2
rm "$FAKE/offline"; echo '<html>' > "$FAKE/published"; push aaa; expect not-json "$(pushed | wc -l)" 3

begin "올리지 못하면 실패로 끝남"
touch "$FAKE/bad-push"; push aaa; expect code "$code" 1

begin "폴더의 번호를 모르면 건너뛰지 않고 실패로 끝남"
label > "$FAKE/published"; push ""; expect code "$code" 1; expect pushed "$(pushed)" ""; expect message "$(says '번호')" 1

# alert.sh는 가짜 journalctl과 curl로 시험한다.
#   journal: 이번 배포(this-run)의 기록, offline: 받는 쪽이 꺼짐, answer: 받는 쪽의 응답(없으면 204), posts: 보낸 결과, args: curl에 붙인 값, config: 주소와 비밀 값
cat > "$work/bin/journalctl" <<'FAKE_JOURNALCTL'
#!/usr/bin/env bash
[[ "$*" != *"-t jungmanchoo-deploy _SYSTEMD_INVOCATION_ID=this-run" ]] || cat "$FAKE/journal"
FAKE_JOURNALCTL
cat > "$work/alert/curl" <<'FAKE_CURL'
#!/usr/bin/env bash
[[ ! -e $FAKE/offline ]] || { printf 000; exit 7; }
echo "$*" >> "$FAKE/args"
cat "${*: -1}" > "$FAKE/config"
jq -c . >> "$FAKE/posts"
cat "$FAKE/answer" 2>/dev/null || printf 204
FAKE_CURL
chmod +x "$work/bin/journalctl" "$work/alert/curl"
url=https://team.example:8443/hooks/deploys token=0123456789abcdef0123456789abcdef
begin_alert() {
  begin "$1"
  printf 'ALERT_URL=%s\nALERT_TOKEN=%s\n' "$url" "$token" > "$FAKE/alert.env"
  echo "web: 새 버전이 켜지지 않았습니다" > "$FAKE/journal"
}
alert() { PATH="$work/alert:$work/bin:$PATH" ALERT_ENV="$FAKE/alert.env" SERVICE_RESULT=$2 INVOCATION_ID=this-run bash "$here/alert.sh" "$1" > "$work/out" 2>&1; code=$?; }
posts() { cat "$FAKE/posts" 2>/dev/null; }

begin_alert "배포가 실패하면 deploy.sh가 쓴 줄만 보냄"
printf '%s\n' "Error: postgresql://api:secret@db/x" "api: 이미지를 받지 못했습니다" >> "$FAKE/journal"
alert deploy exit-code; expect code "$code" 0
expect post "$(posts)" '{"kind":"deploy","result":"exit-code","text":"web: 새 버전이 켜지지 않았습니다\napi: 이미지를 받지 못했습니다"}'

begin_alert "성공도 매번 보냄"
: > "$FAKE/journal"; alert deploy success; alert deploy success; expect code "$code" 0
expect count "$(posts | wc -l)" 2; expect post "$(posts | tail -1)" '{"kind":"deploy","result":"success","text":""}'

begin_alert "백업은 결과만 보냄"
alert backup timeout; expect post "$(posts)" '{"kind":"backup","result":"timeout","text":""}'

begin_alert "비밀 값은 --config로만 넘김"
alert deploy exit-code; expect config "$(cat "$FAKE/config")" "url = \"$url\""$'\n'"header = \"Authorization: Bearer $token\""
expect hidden "$(grep -c -e "$token" -e team.example "$FAKE/args" "$work/out" | cut -d: -f2 | paste -sd+)" 0+0

begin_alert "긴 기록은 잘라서 보냄"
printf 'web: %03000d\n' 0 > "$FAKE/journal"; alert deploy exit-code; expect length "$(posts | jq '.text | length')" 2000

begin_alert "받는 쪽이 꺼졌으면 로그에 남김"
touch "$FAKE/offline"; alert deploy exit-code; expect code "$code" 1; expect message "$(says '보내지 못했습니다')" 1

begin_alert "204가 아닌 응답은 받지 못한 것으로 봄"
for answer in 200 401 503; do
  printf %s "$answer" > "$FAKE/answer"; alert deploy exit-code; expect "code $answer" "$code" 1; expect "message $answer" "$(says "응답 $answer")" 1
done

begin_alert "주소나 비밀 값이 없거나 잘못되면 보내지 않음"
for bad in "ALERT_URL=http://team.example/x ALERT_TOKEN=$token" "ALERT_URL=$url ALERT_TOKEN=short" "ALERT_URL=$url ALERT_TOKEN=$token\"x" "ALERT_URL=$url" "ALERT_TOKEN=$token"; do
  tr ' ' '\n' <<< "$bad" > "$FAKE/alert.env"; alert deploy exit-code; expect "$bad" "$code" 1; expect "message $bad" "$(says ALERT_URL)" 1
done
rm "$FAKE/alert.env"; alert deploy exit-code; expect missing "$code" 1; expect posts "$(posts)" ""

begin "배포와 백업이 끝나면 alert.sh를 부름"
for s in deploy backup; do expect "$s" "$(grep -cxF "ExecStopPost=-/srv/jungmanchoo/alert.sh $s" "$here/systemd/jungmanchoo-$s.service")" 1; done

begin "잘못된 명령을 거절함"
run rollback db; expect code "$code" 2; run remove web; expect code "$code" 2
unbroken

begin "앞단이 api와 clerk의 답을 압축하고, 나눠서 오는 답을 붙잡아 두지 않음"
# 가짜 서버. /json은 2KB를 한 번에, /stream은 clerk의 messages.controller.ts와 같은 헤더로 두 번에 나눠 답한다.
cat > "$work/server.sh" <<'FAKE_SERVER'
read -r _ path _
while read -r line && [ "$line" != "$(printf '\r')" ]; do :; done
head() { printf 'HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Type: %s; charset=utf-8\r\n' "$1"; }
if [ "$path" = /json ]; then
  head application/json; printf 'Content-Length: 2002\r\n\r\n"%02000d"' 0
else
  head text/event-stream; printf 'Cache-Control: no-cache, no-transform\r\nX-Accel-Buffering: no\r\n\r\ndata: first\n\n'
  sleep 4; printf 'data: last\n\n'
fi
FAKE_SERVER
front() { API_ENV_FILE="$work/api.env" docker compose -p jungmanchoo-test -f "$here/compose.yml" "$@" > "$work/out" 2>&1; }
answer() { curl -sS -D "$work/headers" -o "$work/body" "$@"; }
header() { grep -i "^$1:" "$work/headers" | tr -d '\r' | cut -d' ' -f2-; }
raw="\"$(printf '%02000d' 0)\""
mkdir "$STATE_DIR" "$STATE_DIR/front"
for s in web api clerk body-3d; do echo "set \$${s%-3d} fake:4000;" > "$STATE_DIR/front/$s.conf"; done
front up -d --wait front; expect up $? 0
docker run -d --name jungmanchoo-test-fake --network jungmanchoo-test_default --network-alias fake -v "$work/server.sh:/server.sh:ro" \
  "$(docker inspect -f '{{.Config.Image}}' jungmanchoo-test-front-1)" nc -lk -p 4000 -e sh /server.sh > /dev/null
answer --retry 5 --retry-all-errors -f http://127.0.0.1:401/json; expect raw "$(header content-encoding)|$(header vary)" "|Accept-Encoding"; expect raw-body "$(cat "$work/body")" "$raw"
answer -H 'Accept-Encoding: gzip' -H 'Via: 1.1 cdn' http://127.0.0.1:401/json; expect json "$(header content-encoding)|$(header vary)" "gzip|Accept-Encoding"
expect json-body "$([[ $(gunzip -c "$work/body") == "$raw" ]] && echo same)" same; expect smaller "$(($(stat -c %s "$work/body") < 200))" 1
# 2초에 끊는다. 앞단이 답을 모았다가 보내면 그때까지 아무것도 오지 않는다.
answer -N -m 2 --compressed http://127.0.0.1:501/stream 2> /dev/null; expect stream "$(header content-encoding)|$(cat "$work/body")" "gzip|data: first"
answer -H 'Accept-Encoding: gzip' http://127.0.0.1:301/json; expect web "$(header content-encoding)" ""
docker rm -f jungmanchoo-test-fake > /dev/null; front down -v

begin "AWS 서버에서는 compose.aws.yml도 함께 읽음"
mkdir "$work/aws"; cp "$here/deploy.sh" "$here/compose.yml" "$work/aws/"
IMAGE_PREFIX=test/app PATH="$work/bin:$PATH" bash "$work/aws/deploy.sh" > "$work/out" 2>&1; expect app-server "$(cat "$FAKE/compose-file")" "$work/aws/compose.yml"
cp "$here/aws/compose.yml" "$work/aws/compose.aws.yml"; echo 2 > "$FAKE/latest-web"
IMAGE_PREFIX=test/app PATH="$work/bin:$PATH" bash "$work/aws/deploy.sh" > "$work/out" 2>&1; expect aws "$(cat "$FAKE/compose-file")" "$work/aws/compose.yml:$work/aws/compose.aws.yml"

begin "AWS 앞단이 주소를 나누고, 손님의 주소를 CloudFront가 적은 것으로 바꿈"
# 받은 요청을 그대로 돌려주는 가짜 서버
cat > "$work/echo.sh" <<'FAKE_SERVER'
printf 'HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Type: application/json\r\n\r\n'
while read -r line && [ "$line" != "$(printf '\r')" ]; do printf '%s\n' "$line"; done
FAKE_SERVER
mkdir -p "$work/aws/front" "$STATE_DIR/front"; cp "$here/front/default.conf" "$work/aws/front/"; cp "$here/aws/front.conf" "$work/aws/front/aws.conf"; echo > "$work/rds.pem"
for s in web:3000 api:4000 clerk:4100 body-3d:8000; do name=${s%:*}; echo "set \$${name%-3d} fake:${s#*:};" > "$STATE_DIR/front/$name.conf"; done
aws() { API_ENV_FILE="$work/api.env" CLERK_ENV_FILE="$work/api.env" RDS_CERT="$work/rds.pem" ENTRY_PORT=8480 docker compose -p jungmanchoo-test -f "$work/aws/compose.yml" -f "$work/aws/compose.aws.yml" "$@"; }
aws up -d --wait front > "$work/out" 2>&1; expect up $? 0
docker run -d --name jungmanchoo-test-fake --network jungmanchoo-test_default --network-alias fake -v "$work/echo.sh:/echo.sh:ro" \
  "$(docker inspect -f '{{.Config.Image}}' jungmanchoo-test-front-1)" sh -c 'for port in 3000 4000 4100 8000; do nc -lk -p $port -e sh -c "echo port $port >&2; sh /echo.sh" & done; wait' > /dev/null
seen() { curl -sS --retry 5 --retry-connrefused -H 'CloudFront-Viewer-Address: 203.0.113.7:4321' "$@" | tr -d '\r'; }
for _ in $(seq 50); do ! seen http://127.0.0.1:8480/ | grep -q '^GET / ' || break; command sleep 0.2; done
expect web "$(seen http://127.0.0.1:8480/products/1?a=b | head -1)" "GET /products/1?a=b HTTP/1.1"
expect api "$(seen 'http://127.0.0.1:8480/api/products?search=%EC%85%94%EC%B8%A0' | head -1)" "GET /products?search=%EC%85%94%EC%B8%A0 HTTP/1.1"
expect clerk "$(seen http://127.0.0.1:8480/clerk/messages | head -1)" "GET /messages HTTP/1.1"
expect where "$(docker logs jungmanchoo-test-fake 2>&1 | tail -3 | paste -sd' ')" "port 3000 port 4000 port 4100"
expect forged "$(seen -H 'X-Forwarded-For: 198.51.100.1' http://127.0.0.1:8480/clerk/messages | grep -i '^x-forwarded-for')" "X-Forwarded-For: 203.0.113.7"
expect ipv6 "$(curl -sS -H 'CloudFront-Viewer-Address: 2001:db8::7:4321' http://127.0.0.1:8480/ | tr -d '\r' | grep -i '^x-forwarded-for')" "X-Forwarded-For: 2001:db8::7"
expect host "$(seen -H 'Host: shop.example' http://127.0.0.1:8480/api/products | grep -i '^host')" "Host: shop.example"
code() { curl -sS -o /dev/null -w '%{http_code}' "$@"; }
expect no-viewer "$(code http://127.0.0.1:8480/)-$(code -H 'CloudFront-Viewer-Address: x' http://127.0.0.1:8480/)" 400-400
# 체형 서버는 로그인을 확인하지 않는다. 서버 안에서는 닿고, 밖에서 오는 길로는 닿지 않아야 한다.
expect body-inside "$(curl -sS http://127.0.0.1:801/measure | tr -d '\r' | head -1)-$(docker logs jungmanchoo-test-fake 2>&1 | tail -1)" "GET /measure HTTP/1.1-port 8000"
for path in measure body-3d/measure api/measure clerk/measure; do seen "http://127.0.0.1:8480/$path" > /dev/null; done
expect body-outside "$(docker logs jungmanchoo-test-fake 2>&1 | tail -4 | paste -sd' ')" "port 3000 port 3000 port 4000 port 4100"
expect open-ports "$(aws config --format json | jq -c '[.services[].ports[]?|select(.host_ip!="127.0.0.1")|.target]')" "[8080]"
expect photos "$(code -H 'CloudFront-Viewer-Address: 203.0.113.7:4321' http://127.0.0.1:8480/photos/a.jpg)" 404
head -c 7000000 /dev/zero > "$work/big"; expect big "$(code -H 'CloudFront-Viewer-Address: 203.0.113.7:4321' --data-binary @"$work/big" http://127.0.0.1:8480/api/me/body/photos)" 413
# idle.sh가 보는 기록. idle.sh가 보내는 요청을 그대로 보낸다.
front_log() { docker logs jungmanchoo-test-front-1 2>/dev/null; }
before=$(front_log | grep -cx visit); seen http://127.0.0.1:8480/products/1 > /dev/null; expect visit "$(($(front_log | grep -cx visit) - before))" 1
probe=$(grep -o "curl .*/idle-probe" "$here/aws/idle.sh" | sed 's/127.0.0.1\/idle/127.0.0.1:8480\/idle/'); before=$(front_log | grep -cx visit)
bash -c "$probe"; expect probe-code "$?" 0; expect probe "$(front_log | tail -1)-$(($(front_log | grep -cx visit) - before))" probe-0
expect no-address "$(front_log | grep -c -e 203.0.113.7 -e products)" 0
expect certificate "$(aws config --format json | jq -c '[.services[]|select(.environment.NODE_EXTRA_CA_CERTS=="/rds.pem" and any(.volumes[];.target=="/rds.pem"))]|length')" 4
expect clerk-shop "$(aws config --format json | jq -r '.services["clerk-a"].environment.SHOP_API_URL')" "http://front:4000"
docker rm -f jungmanchoo-test-fake > /dev/null; aws down -v > /dev/null 2>&1

begin "3D 옷을 한 번만 압축하고, 바뀌면 새것을 내보냄"
mkdir "$work/photos"; head -c 5000 /dev/zero > "$work/photos/옷.glb"; cp "$work/photos/옷.glb" "$work/photos/a.mjs"
photos() { API_ENV_FILE="$work/api.env" PHOTOS_DIR="$work/photos" docker compose -p jungmanchoo-test -f "$here/compose.yml" "$@" > "$work/out" 2>&1; }
get() { curl -fsS --retry 5 --retry-all-errors -H 'Accept-Encoding: gzip' -D "$work/headers" -o "$work/body" "http://127.0.0.1:600/$1"; }
header() { grep -i "^$1:" "$work/headers" | tr -d '\r' | cut -d' ' -f2; }
same() { gunzip -c "$work/body" | cmp -s - "$work/photos/옷.glb" && echo same; }
photos up -d --wait photos; expect up $? 0
get %EC%98%B7.glb; expect glb "$(header content-encoding) $(header content-type)" "gzip model/gltf-binary"; expect body "$(same)" same
sleep 2; get %EC%98%B7.glb; expect cache "$(header x-cache)" REVALIDATED; expect cached "$(same)" same
head -c 6000 /dev/zero > "$work/photos/옷.glb"
sleep 2; get %EC%98%B7.glb; expect cache-new "$(header x-cache)" EXPIRED; expect new "$(same)" same
get a.mjs; expect mjs "$(header content-type)" text/javascript

begin "상품 사진을 브라우저가 받을 수 있는 것 가운데 AVIF, WebP, JPEG 순서로 보냄"
mkdir "$work/photos/3d"
for f in avif.jpg webp.jpg plain.jpg gone.jpg 3d/c.jpg; do printf JPEG > "$work/photos/$f"; done
for f in avif.jpg gone.jpg 3d/c.jpg; do printf AVIF > "$work/photos/$f.avif"; done
for f in webp.jpg gone.jpg 3d/c.jpg; do printf WEBP > "$work/photos/$f.webp"; done
rm "$work/photos/gone.jpg"
photo() { curl -sS -H "Accept: $2" -D "$work/headers" -o "$work/body" "http://127.0.0.1:600/$1"; echo "$(header content-type) $(header vary) $(cat "$work/body")"; }
chrome='image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
expect avif "$(photo avif.jpg "$chrome")" "image/avif Accept AVIF"
expect webp "$(photo webp.jpg "$chrome")" "image/webp Accept WEBP"
expect plain "$(photo plain.jpg "$chrome")" "image/jpeg Accept JPEG"
expect webp-only "$(photo webp.jpg 'image/webp,*/*')" "image/webp Accept WEBP"
expect webp-only-avif "$(photo avif.jpg 'image/webp,*/*')" "image/jpeg Accept JPEG"
expect old-browser "$(photo webp.jpg '*/*')" "image/jpeg Accept JPEG"
expect 3d "$(photo 3d/c.jpg "$chrome")" "image/jpeg  JPEG"
for f in gone.jpg none.jpg; do photo "$f" "$chrome" > "$work/out"; expect "$f" "$(awk 'NR == 1 { print $2 }' "$work/headers")" 404; done
photos down -v

begin "photos-convert.sh가 새 사진을 WebP로, 새벽에 AVIF로 바꿈"
# 가짜 vips. 이름에 broken이 있으면 쓰다가 실패한다.
mkdir "$work/vips" "$work/shots"; shots="$work/shots"
printf '%s\n' '#!/usr/bin/env bash' 'echo "$*" >> "$0.log"; out=${3%%[*}' '[[ $2 != *broken* ]] || { echo half > "$out"; exit 1; }' 'echo "$2" > "$out"' > "$work/vips/vips"
chmod +x "$work/vips/vips"
convert() { PATH="$work/vips:$PATH" bash "$here/photos-convert.sh" "$1" "${2-$shots}" > "$work/out" 2>&1; code=$?; }
made() { find "$shots" -mindepth 1 ! -name '*.jpg' -printf '%f\n' | sort | paste -sd,; }
same_time() { [[ ! $1 -nt $2 && ! $1 -ot $2 ]] && echo same; }
echo 1 > "$shots/one.jpg"; echo 2 > "$shots/two 2.jpg"
convert webp; expect code "$code" 0; expect webp "$(made)" "one.jpg.webp,two 2.jpg.webp"; expect time "$(same_time "$shots/one.jpg" "$shots/one.jpg.webp")" same
convert webp; expect again "$code,$(cat "$work/out"),$(wc -l < "$work/vips/vips.log")" 0,,2
convert avif; expect avif "$(made)" "one.jpg.avif,two 2.jpg.avif"; expect says "$(cat "$work/out")" "avif 2장을 만들었습니다."
convert avif; expect avif-again "$(cat "$work/out"),$(wc -l < "$work/vips/vips.log")" ,4
cp -p "$shots/one.jpg" "$shots/one.jpg.webp"
convert webp; expect keep-avif "$(made)" "one.jpg.avif,two 2.jpg.avif"
expect options "$(cut -d' ' -f3- "$work/vips/vips.log" | grep -oE '\[Q.*' | sort -u | paste -sd' ')" "[Q=60,subsample_mode=off] [Q=80]"
# 옛 시각을 가진 사진으로 바꿔도 알아챈다.
touch -d 2020-01-01 "$shots/one.jpg"; rm "$shots/two 2.jpg"
convert webp; expect replaced "$(made)" one.jpg.webp
cp "$shots/one.jpg" "$shots/broken.jpg"; echo 3 > "$shots/three.jpg"
convert webp; expect broken "$code" 1; expect names "$(grep -c '^FAIL broken.jpg: webp' "$work/out")" 1; expect rest "$(made)" "one.jpg.webp,three.jpg.webp"
convert avif "$work/none"; expect no-folder "$code" 2; convert png; expect wrong "$code" 2; convert webp ""; expect no-argument "$code" 2
bash=$(command -v bash); PATH="$shots" "$bash" "$here/photos-convert.sh" webp "$shots" > "$work/out" 2>&1; expect no-vips $? 2
for t in webp avif; do expect "$t timer" "$(grep -c "systemd/jungmanchoo-photos@$t.timer " "$here/install.sh")" 1; done

if [[ $failures -gt 0 ]]; then echo "FAIL ${failures}개"; exit 1; fi
echo "PASS deploy.sh, alert.sh"
