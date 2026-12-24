#!/usr/bin/env bash
# 이미지를 서버와 같은 설정으로 켜서 응답을 확인합니다. 사용법: smoke.sh web|api 이미지
set -euo pipefail

service=$1 image=$2
cd "$(dirname "$(readlink -f "$0")")"
export WEB_IMAGE=$image API_IMAGE=$image API_ENV_FILE=/dev/null
compose() { docker compose -p "jungmanchoo-smoke-$service" "$@"; }
trap 'compose down -t 3 >/dev/null 2>&1' EXIT

if ! compose up -d --no-deps --wait --wait-timeout 90 "$service"; then
  compose logs "$service"
  exit 1
fi

case $service in
  api)
    body=$(curl -fsS http://127.0.0.1:4000/health)
    [[ $body == '{"status":"ok"}' ]] || { echo "FAIL api: /health 응답이 다릅니다: $body"; exit 1; }
    ;;
  web)
    # 첫 화면만 보면 CSS와 JS가 빠진 이미지도 통과하므로 파일 하나를 함께 받아 본다.
    page=$(curl -fsS http://127.0.0.1:3000/)
    file=$(grep -oE '/_next/static/[^"\\ ]+\.(css|js)' <<< "$page" | sort -u | awk 'NR == 1')
    [[ -n $file ]] || { echo "FAIL web: 첫 화면에 /_next/static 파일이 없습니다."; exit 1; }
    curl -fsS -o /dev/null "http://127.0.0.1:3000$file"
    ;;
esac
echo "PASS $service"
