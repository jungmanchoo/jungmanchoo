#!/usr/bin/env bash
# idle.sh를 가짜 명령으로 시험합니다. 이 컴퓨터를 끄지 않습니다. 사용법: bash deploy/aws/idle.test.sh
set -uo pipefail

here=$(dirname "$(readlink -f "$0")")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"
failures=0

# 상태는 $FAKE 폴더의 파일로 정한다.
#   time: UTC 시각(HHMM), journal: 1시간 안의 앞단 기록, silent: 확인 요청이 기록되지 않음
#   processes: 켜져 있는 프로세스의 명령, ssh: SSH로 들어온 사람, state-이름: 작업의 상태(없으면 쉬는 중)
#   then-이름: 한 번 기다린 뒤의 상태, later: 기다리는 동안 들어온 손님, half-stop: 타이머를 멈추다 실패함
#   timers: 켜진 타이머, off: 서버를 끈 횟수, bad-명령: 그 명령이 실패함
fake() { { echo '#!/usr/bin/env bash'; echo "[[ ! -e \$FAKE/bad-$1 ]] || exit \"\$(< \"\$FAKE/bad-$1\")\""; cat; } > "$work/bin/$1"; chmod +x "$work/bin/$1"; }
fake date <<'END'
case "$*" in "-u +%H%M") cat "$FAKE/time" ;; +%s) echo 1000 ;; *) exit 99 ;; esac
END
fake journalctl <<'END'
case "$*" in
  "-q -t jungmanchoo-front --since -60min -o cat") cat "$FAKE/journal" ;;
  "-q -t jungmanchoo-front --since @1000 -o cat") cat "$FAKE/fresh" 2>/dev/null; exit 0 ;;
  *) exit 99 ;;
esac
END
fake curl <<'END'
[[ "$*" == *"-H CloudFront-Viewer-Address: 127.0.0.1:1 http://127.0.0.1/idle-probe" ]] || exit 99
[[ -e $FAKE/silent ]] || echo probe > "$FAKE/fresh"
END
# 진짜 pgrep처럼 -f가 없으면 15자까지만 보고, 찾지 못하면 1로 끝난다.
fake pgrep <<'END'
if [[ $1 == -f ]]; then grep -q -- "$2" "$FAKE/processes"; else cut -c1-15 "$FAKE/processes" | grep -q -- "$1"; fi
END
fake loginctl <<'END'
cat "$FAKE/ssh"
END
fake sleep <<'END'
for f in "$FAKE"/then-*; do [[ ! -e $f ]] || mv "$f" "$FAKE/state-${f##*/then-}"; done
[[ ! -e $FAKE/later ]] || mv "$FAKE/later" "$FAKE/journal"
END
fake systemctl <<'END'
case $1 in
  show) cat "$FAKE/state-${*: -1}" 2>/dev/null || printf 'LoadState=loaded\nActiveState=inactive\n' ;;
  is-active) grep -qx -- "$3" "$FAKE/timers" ;;
  stop) shift; for t; do sed -i "/^$t\$/d" "$FAKE/timers"; done; [[ ! -e $FAKE/half-stop ]] ;;
  start) shift; printf '%s\n' "$@" >> "$FAKE/timers" ;;
  poweroff) [[ ! -e $FAKE/no-poweroff ]] || exit 1; echo off >> "$FAKE/off" ;;
  *) exit 99 ;;
esac
END

all="jungmanchoo-backup.timer jungmanchoo-deploy.timer jungmanchoo-small@avif.timer jungmanchoo-small@webp.timer"
# 새벽 1시에 2시간째 켜져 있고 아무도 쓰지 않는 서버. 멈춰야 한다.
begin() {
  name=$1
  export FAKE="$work/fake" RUN_DIR="$work/run" UPTIME_FILE="$work/fake/uptime"
  rm -rf "$FAKE" "$RUN_DIR"; mkdir "$FAKE" "$RUN_DIR"
  echo 1600 > "$FAKE/time"; echo "7200.55 100.00" > "$FAKE/uptime"
  : > "$FAKE/journal"; echo "/usr/bin/dockerd" > "$FAKE/processes"; : > "$FAKE/ssh"
  tr ' ' '\n' <<< "$all" > "$FAKE/timers"
}
run() { PATH="$work/bin:$PATH" bash "$here/idle.sh" "$@" > "$work/out" 2>&1; code=$?; }
timers() { sort "$FAKE/timers" | paste -sd' '; }
offs() { cat "$FAKE/off" 2>/dev/null | wc -l; }
expect() {
  if [[ $2 == "$3" ]]; then return; fi
  echo "FAIL $name: $1 = '$2', 기대한 값 '$3'"; sed 's/^/    /' "$work/out"; failures=$((failures + 1))
}
# 한 가지 까닭만 있을 때 켜 두고, 그 까닭을 적고, 타이머를 그대로 둔다.
stays() { run; expect code "$code" 0; expect off "$(offs)" 0; expect why "$(cat "$work/out")" "켜 둡니다: $1"; expect timers "$(timers)" "${2-$all}"; }
stops() { run; expect code "$code" 0; expect off "$(offs)" 1; }

begin "아무도 쓰지 않으면 한 번 멈춤"
stops; expect timers "$(timers)" ""; expect says "$(cat "$work/out")" "1시간 동안 쓴 사람이 없어 서버를 멈춥니다."

begin "낮에는 켜 두고, 자정부터 9시 50분까지만 멈춤"
# 한국 시각 9시 49분, 9시 50분, 10시, 23시, 23시 59분, 자정
for at in 0049:1 0050:0 0100:0 1400:0 1459:0 1500:1 2359:1 0000:1; do
  begin "UTC ${at%:*}"; echo "${at%:*}" > "$FAKE/time"; run; expect off "$(offs)" "${at#*:}"
done

begin "켜진 지 1시간이 안 됐으면 켜 둠"
echo "3599.99 1" > "$FAKE/uptime"; stays "켜진 지 1시간이 안 됨"
echo "3600.00 1" > "$FAKE/uptime"; stops

begin "접속이 있었으면 켜 둠"
printf '%s\n' probe visit probe > "$FAKE/journal"; stays "1시간 안에 접속이 있었음"

begin "앞단의 다른 기록은 접속으로 세지 않음"
printf '%s\n' probe "2026/12/31 [notice] visit" > "$FAKE/journal"; stops

begin "접속이 기록되지 않으면 켜 둠"
touch "$FAKE/silent"; stays "FAIL 접속이 기록되지 않음"

begin "DB를 연 사람이 있으면 켜 둠"
echo "/usr/bin/ssm-session-worker name-0abc" > "$FAKE/processes"; stays "1시간 안에 서버나 DB에 접속한 사람이 있었음"
echo "/usr/bin/dockerd" > "$FAKE/processes"
touch -d '-65 minutes' "$RUN_DIR/jungmanchoo-last-session"; run; expect "65분 전" "$(offs)" 0
touch -d '-67 minutes' "$RUN_DIR/jungmanchoo-last-session"; run; expect "67분 전" "$(offs)" 1

begin "SSH로 들어온 사람이 있으면 켜 둠"
echo "3 1000 ubuntu - -" > "$FAKE/ssh"; stays "1시간 안에 서버나 DB에 접속한 사람이 있었음"

for job in deploy backup small@webp small@avif; do
  begin "작업($job)이 돌면 켜 두고 타이머를 되돌림"
  printf 'LoadState=loaded\nActiveState=activating\n' > "$FAKE/state-jungmanchoo-$job.service"; stays "jungmanchoo-$job 작업이 도는 중"
  printf 'ActiveState=inactive\nLoadState=not-found\n' > "$FAKE/state-jungmanchoo-$job.service"; run; expect unknown "$(offs)" 0
  : > "$FAKE/state-jungmanchoo-$job.service"; run; expect empty "$(offs)" 0
  printf 'ActiveState=failed\nLoadState=loaded\n' > "$FAKE/state-jungmanchoo-$job.service"; stops
  expect unit "$(find "$here" "$here/../systemd" -name "jungmanchoo-${job/@*/@}.service" | wc -l)" 1
done

begin "짧은 작업은 끝나기를 기다렸다가 멈춤"
state=$FAKE/state-jungmanchoo-deploy.service; printf 'LoadState=loaded\nActiveState=activating\n' > "$state"
printf 'LoadState=loaded\nActiveState=inactive\n' > "$FAKE/then-jungmanchoo-deploy.service"; stops

begin "기다리는 동안 손님이 오면 켜 둠"
printf 'LoadState=loaded\nActiveState=activating\n' > "$state"
printf 'LoadState=loaded\nActiveState=inactive\n' > "$FAKE/then-jungmanchoo-deploy.service"; echo visit > "$FAKE/later"; stays "1시간 안에 접속이 있었음"

begin "타이머를 멈추다 실패하면 되돌림"
touch "$FAKE/half-stop"; run; expect code "$code" 1; expect off "$(offs)" 0; expect timers "$(timers)" "$all"

begin "타이머가 5분마다 되풀이해 부름"
expect again "$(grep -c '^OnUnitInactiveSec=5min$' "$here/jungmanchoo-idle.timer")-$(grep -c '^OnBootSec=5min$' "$here/jungmanchoo-idle.timer")" 1-1

begin "사람이 꺼 둔 타이머는 켜지 않음"
sed -i /deploy/d "$FAKE/timers"; printf 'LoadState=loaded\nActiveState=activating\n' > "$FAKE/state-jungmanchoo-backup.service"
stays "jungmanchoo-backup 작업이 도는 중" "${all/jungmanchoo-deploy.timer /}"
: > "$FAKE/timers"; rm "$FAKE/state-jungmanchoo-backup.service"; stops

begin "끄지 못하면 타이머를 되돌리고 실패로 끝남"
touch "$FAKE/no-poweroff"; run; expect code "$code" 1; expect timers "$(timers)" "$all"

begin "확인하는 명령이 실패하면 켜 둠"
for bad in journalctl:1 curl:7 pgrep:2 loginctl:1 systemctl:1 date:1; do
  begin "${bad%:*} 실패"; echo "${bad#*:}" > "$FAKE/bad-${bad%:*}"; run; expect off "$(offs)" 0
done

begin "까닭이 바뀔 때만 기록함"
echo visit > "$FAKE/journal"; run; run; expect again "$(cat "$work/out")" ""
touch "$FAKE/silent"; rm -f "$FAKE/fresh"; run; expect changed "$(cat "$work/out")" "켜 둡니다: 1시간 안에 접속이 있었음, FAIL 접속이 기록되지 않음"

begin "check는 멈추지 않고 까닭을 모두 보여 줌"
run check; expect ok "$code-$(cat "$work/out")-$(offs)-$(timers)" "0-STOP 지금 멈춰도 됨-0-$all"
echo 0300 > "$FAKE/time"; echo visit > "$FAKE/journal"; printf 'LoadState=loaded\nActiveState=activating\n' > "$FAKE/state-jungmanchoo-deploy.service"
run check; expect all "$(paste -sd/ "$work/out")" "KEEP 9시 50분부터 자정까지는 켜 둠/KEEP 1시간 안에 접속이 있었음/KEEP jungmanchoo-deploy 작업이 도는 중"
run stop; expect wrong "$code" 2

if [[ $failures -gt 0 ]]; then echo "FAIL ${failures}개"; exit 1; fi
echo "PASS idle.sh"
