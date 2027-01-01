#!/usr/bin/env bash
# 배포나 백업이 끝나면 결과를 kjg-t1의 "배포" 화면으로 보냅니다. systemd가 작업이 끝날 때마다 부릅니다(ExecStopPost).
# 사용법: alert.sh deploy|backup, 시험: sudo SERVICE_RESULT=test alert.sh deploy
set -euo pipefail

[[ ${1:-} == deploy || ${1:-} == backup ]] || { echo "사용법: $0 deploy|backup" >&2; exit 2; }
# 받는 주소(ALERT_URL)와 비밀 값(ALERT_TOKEN)을 적은 파일
ALERT_ENV=${ALERT_ENV:-/etc/jungmanchoo/alert.env}
value() { sed -n "s/^$1=//p" "$ALERT_ENV" 2>/dev/null || true; }

url=$(value ALERT_URL)
token=$(value ALERT_TOKEN)
[[ $url =~ ^https://[A-Za-z0-9.:/-]+$ && $token =~ ^[A-Za-z0-9_-]{32,}$ ]] ||
  { echo "결과를 보내지 못했습니다. $ALERT_ENV 의 ALERT_URL이나 ALERT_TOKEN이 없거나 잘못됐습니다."; exit 1; }

# Docker와 DB의 오류에는 비밀번호나 서버 주소가 섞일 수 있어, deploy.sh가 직접 쓴 줄만 보낸다.
journalctl --sync || true
lines=$(journalctl -o cat -t "jungmanchoo-$1" "_SYSTEMD_INVOCATION_ID=${INVOCATION_ID:-}" | grep -E '^(web|api|clerk|body-3d): ' || true)

# 성공도 매번 보낸다. 소식이 끊기면 앱 서버나 타이머가 멈춘 것을 화면에서 알 수 있다. 같은 실패를 한 번만 알리는 일은 받는 쪽이 한다.
# 비밀 값이 프로세스 목록과 로그에 남지 않게 --config로 넘긴다. 받는 쪽이 다시 켜지는 동안은 기다렸다 보낸다.
code=$(jq -n --arg kind "$1" --arg result "$SERVICE_RESULT" --arg text "$lines" '{kind: $kind, result: $result, text: $text[0:2000]}' |
  curl -sS -m 10 --retry 5 --retry-delay 5 --retry-connrefused --retry-max-time 30 -o /dev/null -w '%{http_code}' \
    -H 'Content-Type: application/json' -d @- --config <(printf 'url = "%s"\nheader = "Authorization: Bearer %s"\n' "$url" "$token") 2>/dev/null) || true
# 주소가 틀리면 kjg-t1이 첫 화면을 200으로 돌려주므로 204만 받은 것으로 본다.
[[ $code == 204 ]] || { echo "결과를 보내지 못했습니다(응답 ${code:-없음}). 받는 쪽이 꺼졌거나 주소나 비밀 값이 다릅니다."; exit 1; }
