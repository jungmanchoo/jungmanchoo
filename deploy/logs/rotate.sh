#!/bin/sh
# 로그 파일이 커지면 나눠 담습니다. /etc/cron.hourly에 설치되어 한 시간마다 실행됩니다.
exec /usr/sbin/logrotate --state /srv/jungmanchoo/logrotate.status /srv/jungmanchoo/logrotate.conf
