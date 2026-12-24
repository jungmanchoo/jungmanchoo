#!/usr/bin/env bash
# 앱 서버에 팀원 계정을 만들거나 지웁니다. 접속은 Tailscale 정책에서 따로 허용합니다.
# 사용법: sudo accounts.sh add 이름... | sudo accounts.sh remove 이름
set -euo pipefail

GROUP=takealook # 로그만 읽을 수 있는 그룹

check_name() {
  if [[ ! $1 =~ ^[a-z][a-z0-9-]{1,30}$ ]]; then echo "쓸 수 없는 이름입니다: '$1'" >&2; exit 2; fi
}

add() {
  local uid=2001 limits
  # 지운 계정의 제한 폴더는 남겨 둔다. 그 번호를 다시 쓰면 새 사람이 이전 사람의 파일을 읽게 된다.
  while getent passwd "$uid" >/dev/null || [[ -e /etc/systemd/system/user-$uid.slice.d ]]; do uid=$((uid + 1)); done
  [[ $uid -lt 3000 ]] || { echo "쓸 수 있는 번호가 없습니다." >&2; exit 1; }
  limits=/etc/systemd/system/user-$uid.slice.d
  mkdir "$limits"
  # 한 사람이 메모리를 다 써서 화면이 멈추지 않게 제한한다. 클라우드 정보 주소도 막는다.
  cat > "$limits/jungmanchoo.conf" <<'CONF'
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
    [[ $# -eq 1 ]] || { echo "한 번에 한 명만 지웁니다." >&2; exit 2; }
    uid=$(id -u "$1")
    [[ $uid -ge 2001 && $uid -lt 3000 ]] || { echo "팀원 계정이 아닙니다: $1" >&2; exit 1; }
    usermod --lock --expiredate 1 "$1"
    loginctl terminate-user "$1" 2>/dev/null || true
    pkill -KILL -u "$uid" || true
    for _ in 1 2 3 4 5; do pgrep -u "$uid" >/dev/null || break; sleep 1; done
    userdel "$1"
    # 같은 이름을 다시 만들 때 새 홈 폴더가 생기도록 옮겨 둔다.
    kept=/home/.removed-$1-$uid
    [[ ! -d /home/$1 ]] || mv "/home/$1" "$kept"
    echo "지웠습니다: $1. 파일은 $kept 에 남아 있고, 관리자만 볼 수 있습니다."
    ;;
  *) echo "사용법: $0 add 이름... | $0 remove 이름" >&2; exit 2 ;;
esac
