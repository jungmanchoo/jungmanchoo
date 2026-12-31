#!/usr/bin/env bash
# deploy.sh를 가짜 docker로, compose.yml을 진짜 docker로, alert.sh를 가짜 curl로 시험합니다. 사용법: bash deploy/deploy.test.sh
set -uo pipefail

here=$(dirname "$(readlink -f "$0")")
work=$(mktemp -d)
trap 'chmod -R u+w "$work"; rm -rf "$work"' EXIT
mkdir "$work/bin"
failures=0

# 가짜 docker. 상태는 $FAKE 폴더의 파일로 정한다.
#   latest-web: develop이 가리키는 번호, broken: 안 켜지는 이미지들, kill: 켜는 도중 배포를 죽일 이미지
#   offline: 저장소 끊김, offline-digest: 번호로 받을 때만 끊김, bad-config: 설정 파일이 잘못됨
#   pending: 바꿀 표를 확인한 결과(pending.mjs의 끝 번호), bad-table: 표 바꾸기 실패, bad-backup: 백업 실패
#   steps: 표와 백업과 api를 켠 순서
#   published: 올라가 있는 이미지의 정보, pushed: 올린 이미지, bad-push: 올리기 실패
cat > "$work/bin/docker" <<'FAKE_DOCKER'
#!/usr/bin/env bash
service_of() { sed -E 's/.*-(web|api|clerk)[:@-].*/\1/' <<< "$1"; }
case "$1 ${2:-}" in
  "pull -q") [[ ! -e $FAKE/offline ]] && { [[ $3 != *@* ]] || [[ ! -e $FAKE/offline-digest ]]; } ;;
  "image inspect") s=$(service_of "${*: -1}"); echo "other.example/x-$s@sha256:zzz"; echo "test/app-$s@sha256:$(cat "$FAKE/latest-$s")" ;;
  "image ls") cat "$FAKE/images" 2>/dev/null ;;
  "image rm") echo "$3" >> "$FAKE/removed" ;;
  "inspect -f")
    s=$(service_of "$4")
    if [[ $3 == *Health* ]]; then [[ ! -e $FAKE/running-$s ]] || cat "$FAKE/health-$s" 2>/dev/null || echo healthy; else cat "$FAKE/running-$s" 2>/dev/null; fi ;;
  "compose config") [[ ! -e $FAKE/bad-config ]] ;;
  "compose run")
    case "$*" in
      *" api node prisma/pending.mjs") echo "check $API_IMAGE" >> "$FAKE/steps"; exit "$(cat "$FAKE/pending" 2>/dev/null || echo 0)" ;;
      *" api node_modules/.bin/prisma migrate deploy") echo "tables $API_IMAGE" >> "$FAKE/steps"; [[ ! -e $FAKE/bad-table ]] || exit 1; rm -f "$FAKE/pending" ;;
      *) echo "fake docker: $*" >&2; exit 99 ;;
    esac ;;
  "compose up")
    s=${*: -1}
    [[ $s != api ]] || echo "up $API_IMAGE" >> "$FAKE/steps"
    case $s in web) image=$WEB_IMAGE ;; api) image=$API_IMAGE ;; clerk) image=$CLERK_IMAGE ;; esac
    echo "$image" >> "$FAKE/started-$s"
    rm -f "$FAKE/running-$s" "$FAKE/health-$s"
    if grep -qxF "$image" "$FAKE/kill" 2>/dev/null; then kill -9 "$PPID"; exit 1; fi
    # 진짜 Docker처럼, 정상이 되지 못한 컨테이너도 켜진 채로 둔다.
    echo "$image" > "$FAKE/running-$s"
    if grep -qxF "$image" "$FAKE/broken" 2>/dev/null; then echo unhealthy > "$FAKE/health-$s"; exit 1; fi ;;
  "compose stop") rm -f "$FAKE/running-$3" ;;
  "buildx imagetools") [[ ! -e $FAKE/offline ]] && cat "$FAKE/published" 2>/dev/null ;;
  "push --all-tags") echo "$3" >> "$FAKE/pushed"; [[ ! -e $FAKE/bad-push ]] ;;
  *) echo "fake docker: $*" >&2; exit 99 ;;
esac
FAKE_DOCKER
cat > "$work/backup.sh" <<'FAKE_BACKUP'
#!/usr/bin/env bash
echo backup >> "$FAKE/steps"
[[ ! -e $FAKE/bad-backup ]]
FAKE_BACKUP
chmod +x "$work/bin/docker" "$work/backup.sh"
export BACKUP="$work/backup.sh"

begin() {
  name=$1
  export FAKE="$work/fake" STATE_DIR="$work/state"
  rm -rf "$FAKE" "$STATE_DIR"; mkdir "$FAKE"
  for s in web api clerk; do echo 1 > "$FAKE/latest-$s"; done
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
# 첫 배포를 마치고 새 api를 올린 상태. 그 뒤의 순서만 본다.
new_api() { run; rm "$FAKE/steps"; echo 2 > "$FAKE/latest-api"; }
steps() { sed -E 's/test\/app-api@sha256://' "$FAKE/steps" 2>/dev/null | paste -sd, -; }

begin "첫 배포"
run; expect code "$code" 0; expect web "$(running web)" "$(image web 1)"; expect api "$(running api)" "$(image api 1)"; expect clerk "$(running clerk)" "$(image clerk 1)"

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
run; expect code-again "$code" 0; expect starts "$(starts web)" 3; expect says-skipped "$(says '^web: 실패한 새 버전을 건너뜁니다')" 1; expect others "$(wc -l < "$work/out")" 1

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

begin "껄룩이가 안 켜지면 껄룩이만 되돌림"
run; for s in web clerk; do echo 2 > "$FAKE/latest-$s"; done; image clerk 2 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 2)"; expect clerk "$(running clerk)" "$(image clerk 1)"
echo 3 > "$FAKE/latest-clerk"; run; run rollback clerk; expect rollback "$(running clerk)" "$(image clerk 1)"

begin "처음부터 안 켜진 껄룩이는 retry로만 다시 켬"
image clerk 1 > "$FAKE/broken"
run; expect code "$code" 1; expect web "$(running web)" "$(image web 1)"; expect clerk "$(running clerk)" ""
echo 2 > "$FAKE/latest-web"; run; expect web-updates "$(running web)" "$(image web 2)"; expect starts "$(starts clerk)" 1
rm "$FAKE/broken"; run restart clerk; expect restart "$code" 1; run; expect still-off "$(running clerk)" ""
run retry clerk; run; expect code-after "$code" 0; expect clerk-after "$(running clerk)" "$(image clerk 1)"

begin "껄룩이만 꺼 두어도 web은 배포하고, 다시 켤 수 있음"
run; rm "$FAKE/running-clerk"; echo 2 > "$FAKE/latest-web"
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
cat > "$work/bin/curl" <<'FAKE_CURL'
#!/usr/bin/env bash
[[ ! -e $FAKE/offline ]] || { printf 000; exit 7; }
echo "$*" >> "$FAKE/args"
cat "${*: -1}" > "$FAKE/config"
jq -c . >> "$FAKE/posts"
cat "$FAKE/answer" 2>/dev/null || printf 204
FAKE_CURL
chmod +x "$work/bin/journalctl" "$work/bin/curl"
url=https://team.example:8443/hooks/deploys token=0123456789abcdef0123456789abcdef
begin_alert() {
  begin "$1"
  printf 'ALERT_URL=%s\nALERT_TOKEN=%s\n' "$url" "$token" > "$FAKE/alert.env"
  echo "web: 새 버전이 켜지지 않았습니다" > "$FAKE/journal"
}
alert() { PATH="$work/bin:$PATH" ALERT_ENV="$FAKE/alert.env" SERVICE_RESULT=$2 INVOCATION_ID=this-run bash "$here/alert.sh" "$1" > "$work/out" 2>&1; code=$?; }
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
