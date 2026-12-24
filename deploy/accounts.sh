#!/usr/bin/env bash
# 앱 서버에 팀원 계정을 만들거나 지웁니다. 접속은 Tailscale 정책에서 따로 허용합니다.
# 사용법: sudo accounts.sh add 이름... | sudo accounts.sh remove 이름
set -euo pipefail

GROUP=takealook # 로그만 읽을 수 있는 그룹

check_name() {
  if [[ ! $1 =~ ^[a-z][a-z0-9-]{1,30}$ ]]; then echo "쓸 수 없는 이름입니다: '$1'" >&2; exit 2; fi
}

add() {
  local uid=2001
  while getent passwd "$uid" >/dev/null || [[ -e /etc/systemd/system/user-$uid.slice.d ]]; do uid=$((uid + 1)); done
  # 한 사람이 메모리를 다 써서 화면이 멈추지 않게 제한한다. 클라우드 정보 주소도 막는다.
  mkdir -p "/etc/systemd/system/user-$uid.slice.d"
  cat > "/etc/systemd/system/user-$uid.slice.d/jungmanchoo.conf" <<'CONF'
[Slice]
MemoryMax=100M
MemorySwapMax=200M
TasksMax=100
CPUWeight=20
IPAddressDeny=169.254.169.254
CONF
  systemctl daemon-reload
  useradd --create-home --key HOME_MODE=0700 --uid "$uid" --shell /bin/bash --groups "$GROUP" --password '*' "$1"
  echo "만들었습니다: $1 (UID $uid)"
}

[[ $# -ge 2 ]] || { echo "사용법: $0 add 이름... | $0 remove 이름" >&2; exit 2; }
command=$1
shift
for name in "$@"; do check_name "$name"; done

case $command in
  add)
    for name in "$@"; do
      if getent passwd "$name" >/dev/null; then echo "이미 있는 계정입니다: $name" >&2; exit 1; fi
    done
    getent group "$GROUP" >/dev/null || groupadd --system "$GROUP"
    for name in "$@"; do add "$name"; done
    ;;
  remove)
    uid=$(id -u "$1")
    [[ $uid -ge 2001 && $uid -lt 3000 ]] || { echo "팀원 계정이 아닙니다: $1" >&2; exit 1; }
    loginctl terminate-user "$1" 2>/dev/null || true
    userdel "$1"
    rm -r "/etc/systemd/system/user-$uid.slice.d"
    systemctl daemon-reload
    echo "지웠습니다: $1. 파일은 /home/$1 에 남아 있습니다."
    ;;
  *) echo "사용법: $0 add 이름... | $0 remove 이름" >&2; exit 2 ;;
esac
