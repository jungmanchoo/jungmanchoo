#!/usr/bin/env bash
# 앱 서버에 배포 파일을 설치합니다. 타이머는 켜지 않습니다.
# 사용법: sudo ./install.sh | sudo ./install.sh check (서버에 있는 파일이 이 폴더와 같은지 비교)
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

files=(
  "compose.yml /srv/jungmanchoo/compose.yml 644"
  "front/default.conf /srv/jungmanchoo/front/default.conf 644"
  "photos.conf /srv/jungmanchoo/photos.conf 644"
  "deploy.sh /srv/jungmanchoo/deploy.sh 755"
  "backup.sh /srv/jungmanchoo/backup.sh 755"
  "alert.sh /srv/jungmanchoo/alert.sh 755"
  "accounts.sh /srv/jungmanchoo/accounts.sh 755"
  "photos-convert.sh /srv/jungmanchoo/photos-convert.sh 755"
  "systemd/jungmanchoo-deploy.service /etc/systemd/system/jungmanchoo-deploy.service 644"
  "systemd/jungmanchoo-deploy.timer /etc/systemd/system/jungmanchoo-deploy.timer 644"
  "systemd/jungmanchoo-backup.service /etc/systemd/system/jungmanchoo-backup.service 644"
  "systemd/jungmanchoo-backup.timer /etc/systemd/system/jungmanchoo-backup.timer 644"
  "systemd/jungmanchoo-photos@.service /etc/systemd/system/jungmanchoo-photos@.service 644"
  "systemd/jungmanchoo-photos@webp.timer /etc/systemd/system/jungmanchoo-photos@webp.timer 644"
  "systemd/jungmanchoo-photos@avif.timer /etc/systemd/system/jungmanchoo-photos@avif.timer 644"
  "logs/rsyslog.conf /etc/rsyslog.d/30-jungmanchoo.conf 644"
  "logs/logrotate.conf /srv/jungmanchoo/logrotate.conf 644"
  "logs/rotate.sh /etc/cron.hourly/jungmanchoo-logs 755"
)

if [[ ${1:-} == check ]]; then
  result=0
  for line in "${files[@]}"; do
    read -r from to _ <<< "$line"
    if cmp -s "$from" "$to"; then echo "PASS $to"; else echo "FAIL $to"; result=1; fi
  done
  exit "$result"
fi

getent group takealook >/dev/null || groupadd --system takealook
install -d -m 700 /srv/jungmanchoo /etc/jungmanchoo /var/backups/jungmanchoo
# 앞단(front)의 계정이 읽는다.
install -d -m 755 /srv/jungmanchoo/front
# rsyslog(syslog 계정)가 쓰고 takealook 그룹이 읽는다.
install -d -o syslog -g takealook -m 2750 /var/log/jungmanchoo
for line in "${files[@]}"; do
  read -r from to mode <<< "$line"
  install -m "$mode" "$from" "$to"
done
# cron으로 돌린 프로그램에는 팀원 계정의 메모리 제한이 걸리지 않아서 관리자만 쓰게 한다.
[[ -e /etc/cron.allow ]] || printf '%s\n' root "${SUDO_USER:-root}" | sort -u > /etc/cron.allow
systemctl daemon-reload
rsyslogd -N1 >/dev/null 2>&1 || { echo "rsyslog 설정이 잘못됐습니다. rsyslogd -N1 로 확인하세요." >&2; exit 1; }
systemctl restart rsyslog
echo "설치했습니다. 타이머는 systemctl enable --now 로 직접 켭니다."
