#!/usr/bin/env bash
# 밤에 아무도 쓰지 않으면 AWS 서버를 멈춥니다. jungmanchoo-idle.timer가 5분마다 부릅니다. 확인하지 못한 것이 있으면 켜 둡니다.
# 사용법: sudo idle.sh | sudo idle.sh check (멈추지 않고 켜 두는 까닭만 보여 줌)
# 순서와 기준은 docs/specs/aws-idle-stop.md에 있습니다.
set -euo pipefail

RUN_DIR=${RUN_DIR:-/run}
UPTIME_FILE=${UPTIME_FILE:-/proc/uptime}
jobs=(jungmanchoo-deploy jungmanchoo-backup jungmanchoo-small@webp jungmanchoo-small@avif)
mode=${1:-run}
[[ $# -le 1 && $mode =~ ^(run|check)$ ]] || { echo "사용법: $0 | $0 check" >&2; exit 2; }

reasons=()
keep() { reasons+=("$1"); }

# 10시부터 23시까지 켜 두고, 1시간을 23시부터 세므로 자정까지다. 9시 55분의 예약이 멈추는 중인 서버를 켜려다 실패하지 않게 9시 50분부터 켜 둔다.
now=$(date -u +%H%M)
[[ $now < 0050 || ! $now < 1500 ]] || keep "9시 50분부터 자정까지는 켜 둠"

read -r up _ < "$UPTIME_FILE"
[[ ${up%.*} -ge 3600 ]] || keep "켜진 지 1시간이 안 됨"

# 사이트나 서버를 쓴 사람이 있는지 본다.
used() {
  local lines ssh recent found=0
  # 앞단(aws/front.conf)은 손님의 요청마다 visit 한 낱말만 남긴다.
  if lines=$(journalctl -q -t jungmanchoo-front --since -60min -o cat); then
    ! grep -qx visit <<< "$lines" || keep "1시간 안에 접속이 있었음"
  else
    keep "FAIL 접속 기록을 읽지 못함"
  fi
  # DB 접속은 Session Manager의 프로세스로만 보인다. 프로세스 이름은 15자에서 잘려 -f로 찾는다.
  pgrep -f ssm-session-worker > /dev/null || found=$?
  if ssh=$(loginctl list-sessions --no-legend) && [[ $found -le 1 ]]; then
    if [[ $found == 0 || -n $ssh ]]; then touch "$RUN_DIR/jungmanchoo-last-session"; fi
    # 5분마다 보므로 마지막으로 본 뒤 6분까지 더 있었을 수 있다.
    recent=$(find "$RUN_DIR" -maxdepth 1 -name jungmanchoo-last-session -mmin -66)
    [[ -z $recent ]] || keep "1시간 안에 서버나 DB에 접속한 사람이 있었음"
  else
    keep "FAIL 서버에 접속한 사람이 있는지 보지 못함"
  fi
}
used

# visit이 없는 것이 아무도 오지 않은 것인지, 기록이 남지 않는 것인지 가린다. 주소의 포트가 없으면 앞단이 400으로 막고 visit을 남긴다.
logged() {
  local since try lines
  since=$(date +%s)
  curl -fsS -m 5 -o /dev/null -H 'CloudFront-Viewer-Address: 127.0.0.1:1' http://127.0.0.1/idle-probe 2>/dev/null || return 1
  for try in 1 2 3 4 5; do
    lines=$(journalctl -q -t jungmanchoo-front --since "@$since" -o cat) || return 1
    ! grep -qx probe <<< "$lines" || return 0
    sleep 1
  done
  return 1
}
logged || keep "FAIL 접속이 기록되지 않음"

# oneshot이라 도는 동안에는 activating이다. 없는 이름에도 inactive라고 답하므로 LoadState도 본다.
busy() {
  local job state
  for job in "${jobs[@]}"; do
    state=$(systemctl show -p LoadState -p ActiveState "$job.service") || state=
    [[ $state == *LoadState=loaded* && $state =~ ActiveState=(inactive|failed)($|$'\n') ]] || { echo "$job"; return; }
  done
}

if [[ $mode == check ]]; then
  job=$(busy); [[ -z $job ]] || keep "$job 작업이 도는 중"
  for reason in "${reasons[@]}"; do echo "KEEP $reason"; done
  [[ ${#reasons[@]} -gt 0 ]] || echo "STOP 지금 멈춰도 됨"
  exit 0
fi

if [[ ${#reasons[@]} == 0 ]]; then
  # 보는 사이에 새로 시작하지 않게 타이머를 먼저 멈춘다. 서버를 멈추지 않게 되면 켜져 있던 것만 다시 켠다.
  timers=()
  for job in "${jobs[@]}"; do ! systemctl is-active -q "$job.timer" || timers+=("$job.timer"); done
  if [[ ${#timers[@]} -gt 0 ]]; then
    trap 'systemctl start "${timers[@]}"' EXIT
    systemctl stop "${timers[@]}"
  fi
  # 배포와 사진 확인은 1분마다 돌아 이 스크립트와 계속 겹칠 수 있다. 바로 포기하면 서버가 멈추지 않으니 짧은 작업은 30초까지 기다린다.
  for _ in {1..15}; do
    job=$(busy); [[ -n $job ]] || break
    sleep 2
  done
  if [[ -n $job ]]; then keep "$job 작업이 도는 중"; else used; fi
  if [[ ${#reasons[@]} == 0 ]]; then
    echo "1시간 동안 쓴 사람이 없어 서버를 멈춥니다."
    systemctl poweroff
    trap - EXIT
    exit 0
  fi
fi

# 까닭이 바뀔 때만 남긴다. 계속 켜져 있으면 왜 그런지 journalctl -t jungmanchoo-idle로 본다.
why=$(printf '%s, ' "${reasons[@]}")
if [[ $why != "$(cat "$RUN_DIR/jungmanchoo-idle" 2>/dev/null)" ]]; then
  echo "켜 둡니다: ${why%, }"
  printf %s "$why" > "$RUN_DIR/jungmanchoo-idle"
fi
