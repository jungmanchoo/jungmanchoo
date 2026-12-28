#!/usr/bin/env bash
# 배포나 백업이 실패하면 Discord로 알립니다. systemd가 작업이 끝날 때마다 부릅니다(ExecStopPost).
# 사용법: alert.sh deploy|backup, 시험: sudo SERVICE_RESULT=시험 alert.sh deploy
set -euo pipefail

case ${1:-} in
  deploy) title=배포 ;;
  backup) title=백업 ;;
  *) echo "사용법: $0 deploy|backup" >&2; exit 2 ;;
esac
# DISCORD_WEBHOOK_URL을 적은 파일
ALERT_ENV=${ALERT_ENV:-/etc/jungmanchoo/alert.env}
# 마지막으로 보낸 알림. 디스크가 가득 차서 실패할 때도 적을 수 있게 메모리(/run)에 둔다.
sent=${ALERT_STATE:-/run/jungmanchoo-alert}.$1

if [[ $SERVICE_RESULT == success ]]; then rm -f "$sent"; exit 0; fi

# Docker와 DB의 오류에는 비밀번호나 서버 주소가 섞일 수 있어, deploy.sh가 직접 쓴 줄만 보낸다.
journalctl --sync || true
lines=$(journalctl -o cat -t "jungmanchoo-$1" "_SYSTEMD_INVOCATION_ID=${INVOCATION_ID:-}" | grep -E '^(web|api|clerk): ' || true)
text="**팀 서버 $title 실패** ($SERVICE_RESULT)"$'\n'"${lines:+$lines$'\n'}자세히: sudo journalctl -u jungmanchoo-$1"

# 배포는 1분마다 다시 해 보므로, 같은 실패가 이어지면 처음 한 번만 보낸다. 백업은 하루에 한 번이라 매번 보낸다.
[[ $1 == backup || $(cat "$sent" 2>/dev/null) != "$text" ]] || exit 0

url=$(sed -n 's/^DISCORD_WEBHOOK_URL=//p' "$ALERT_ENV" 2>/dev/null || true)
[[ $url =~ ^https://(discord|discordapp)\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$ ]] ||
  { echo "알림을 보내지 못했습니다. $ALERT_ENV 의 DISCORD_WEBHOOK_URL이 없거나 잘못됐습니다."; exit 1; }

# 주소를 아는 사람은 누구나 글을 쓸 수 있으므로, 프로세스 목록과 로그에 남지 않게 넘긴다.
jq -n --arg text "$text" '{content: $text[0:1900], allowed_mentions: {parse: []}}' |
  curl -fsS -m 10 --retry 2 --retry-max-time 30 -o /dev/null -H 'Content-Type: application/json' -d @- --config <(printf 'url = "%s"\n' "$url") 2>/dev/null ||
  { echo "알림을 보내지 못했습니다. 다음에 실패하면 다시 보냅니다."; exit 1; }
printf '%s\n' "$text" > "$sent"
