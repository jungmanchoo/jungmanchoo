#!/usr/bin/env bash
# install.sh를 잠깐 켠 우분투 컨테이너 안에서 시험합니다. apt-get, curl, systemctl처럼 서버를 바꾸거나 밖에 묻는 명령은 가짜입니다.
# 사용법: bash deploy/aws/install.test.sh
set -uo pipefail

if [[ ${1:-} != inside ]]; then
  deploy=$(dirname "$(dirname "$(readlink -f "$0")")")
  exec docker run --rm --name "aws-install-test-$$" --network none -v "$deploy:/deploy:ro" ubuntu:24.04 bash /deploy/aws/install.test.sh inside
fi

failures=0
pass() { if [[ $2 == "$3" ]]; then echo "PASS $1"; else echo "FAIL $1: '$2', 기대한 값 '$3'"; failures=$((failures + 1)); fi; }
export FAKE=/fake PATH="/fake/bin:$PATH"
mkdir -p /fake/bin
cp -r /deploy /work
echo '{"진짜 설정": "대신 쓰는 것"}' > /work/aws/cloudwatch-agent.json

# 가짜 명령은 부른 말을 $FAKE/log에 적는다. bad-cert: 인증서 대신 다른 것을 받음, cut-cert: 인증서가 잘림, signer: agent에 서명한 키, offline: 받지 못함, swap: 켜져 있는 스왑
fake() { { echo '#!/usr/bin/env bash'; echo 'echo "${0##*/} $*" >> "$FAKE/log"'; cat; } > "/fake/bin/$1"; chmod +x "/fake/bin/$1"; }
# 패키지가 만드는 계정과 폴더. 이것보다 deploy/install.sh를 먼저 부르면 실패한다.
fake apt-get <<'END'
[[ $1 != update || ! -e $FAKE/busy ]] || { rm $FAKE/busy; exit 100; }
[[ $1 == install ]] || exit 0
getent passwd syslog > /dev/null || useradd --system syslog
mkdir -p /etc/rsyslog.d /etc/cron.hourly /etc/systemd/system
END
fake curl <<'END'
[[ ! -e $FAKE/offline ]] || exit 6
while [[ $1 != -o ]]; do shift; done
case $3 in
  *-bundle.pem) if [[ -e $FAKE/bad-cert ]]; then echo '<html>'; elif [[ -e $FAKE/cut-cert ]]; then echo '-----BEGIN CERTIFICATE-----'; else printf -- '-----BEGIN CERTIFICATE-----\n%s\n-----END CERTIFICATE-----\n' "$3"; fi ;;
  *) echo "$3" ;;
esac > "$2"
END
fake dpkg <<'END'
mkdir -p /opt/aws/amazon-cloudwatch-agent/bin /opt/aws/amazon-cloudwatch-agent/etc
cp "$FAKE/bin/ctl" /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl
END
fake ctl < /dev/null
fake gpg <<< '[[ $* != *--verify* ]] || echo "[GNUPG:] VALIDSIG 1 2026-12-09 $(cat "$FAKE/signer")"'
echo 937616F3450B7D806CBD9725D58167303B789C72 > /fake/signer
fake systemctl < /dev/null
fake sleep < /dev/null
fake rsyslogd < /dev/null
fake fallocate <<< 'touch "$3"'
fake mkswap < /dev/null
fake swapon <<< 'if [[ $1 == --show ]]; then cat "$FAKE/swap" 2>/dev/null; else echo "$1" > "$FAKE/swap"; fi; exit 0'

echo "Amazon EC2" > /fake/ec2
echo "QEMU" > /fake/other
export VENDOR_FILE=/fake/ec2
run() { : > /fake/log; bash /work/aws/install.sh "$@" > /fake/out 2>&1; echo $?; }
said() { grep -c -- "$1" /fake/out; }
asked() { grep -c -- "$1" /fake/log; }
# 서버의 모든 파일의 이름, 권한, 내용
state() { find /srv /etc /opt -printf '%p %m %u %g\n' -type f -exec md5sum {} + | sort | md5sum; }

before=$(state)
pass "앱 서버에서는 거절하고 아무것도 바꾸지 않음" "$(VENDOR_FILE=/fake/other run photos-bucket)-$(VENDOR_FILE=/fake/none run photos-bucket)-$(asked .)-$(said 'AWS 서버가 아닙니다')-$(state)" "1-1-0-1-$before"
pass "버킷이 없거나 이름이 이상하면 거절함" "$(run)-$(run 'a b')-$(run 'x=1')-$(run $'photos\nPATH=/tmp')-$(run one two)-$(state)" "2-2-2-2-2-$before"
mv /work/aws/cloudwatch-agent.json /fake/
pass "로그 설정 파일이 없으면 시작하기 전에 알림" "$(run photos-bucket)-$(said 'aws/cloudwatch-agent.json 파일이 없습니다')-$(asked .)-$(state)" "1-1-0-$before"
mv /fake/cloudwatch-agent.json /work/aws/

pass "관리자가 아니면 거절함" "$(setpriv --reuid=65534 bash /work/aws/install.sh photos-bucket > /fake/out 2>&1; echo $?)-$(said 'sudo로 실행하세요')-$(state)" "1-1-$before"
echo 0000 > /fake/signer
pass "다른 키로 서명한 agent는 설치하지 않음" "$(run photos-bucket)-$(said '서명이 맞지 않습니다')-$(asked '^dpkg')" 1-1-0
echo 937616F3450B7D806CBD9725D58167303B789C72 > /fake/signer

touch /fake/bad-cert
pass "인증서가 아닌 것을 받으면 멈춤" "$(run photos-bucket)-$(ls -A /etc/jungmanchoo)" 1-aws.env
mv /fake/bad-cert /fake/cut-cert
pass "잘린 인증서를 받아도 멈춤" "$(run photos-bucket)-$(ls -A /etc/jungmanchoo)" 1-aws.env
rm /fake/cut-cert /fake/swap

touch /fake/busy
pass "apt가 바쁘면 기다렸다가 설치함" "$(run photos-bucket)-$(asked '^apt-get update')" 0-2
[[ $failures == 0 ]] || cat /fake/out
pass "켜는 방법을 알려 주고 타이머는 켜지 않음" "$(said '^  sudo systemctl enable --now')-$(asked 'systemctl.*\(enable\|start .*timer\)')" 3-0
pass "로그 보내기를 켬" "$(grep '^amazon-cloudwatch-agent-ctl' /fake/log)" "amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -c file:/opt/aws/amazon-cloudwatch-agent/etc/jungmanchoo.json -s"
missing=$(for package in ca-certificates curl gnupg docker.io docker-compose-v2 libvips-tools libheif-plugin-aomenc libheif-plugin-libde265 python3-boto3 jq rsyslog; do grep -q "^apt-get install.* $package\( \|$\)" /fake/log || echo "$package"; done)
pass "필요한 프로그램을 모두 설치함" "$missing" ""
unit=/etc/systemd/system/jungmanchoo-small@.service
pass "사진 작업은 S3에 갈 수 있고, 비밀 값은 읽지 못함" "$(grep -c '^PrivateNetwork=yes' $unit)-$(grep -c '^InaccessiblePaths=/etc/jungmanchoo$' $unit)-$(grep -c '^ProtectSystem=strict$' $unit)" 0-1-1
pass "사진 작업에 3D 몸 폴더를 넘김" "$(sed -n 's/^ExecStart=//p' $unit)" "/srv/jungmanchoo/aws/photos.py %i /srv/jungmanchoo/photos/3d/bodies"
pass "새 systemd 파일을 둔 뒤 다시 읽게 함" "$(grep '^systemctl' /fake/log | tail -n 1)" "systemctl daemon-reload"
pass "aws.env" "$(paste -sd' ' /etc/jungmanchoo/aws.env)" "BUCKET=photos-bucket AWS_DEFAULT_REGION=ap-northeast-2"
modes() { stat -c %a "$@" | paste -sd' '; }
pass "비밀 값의 폴더는 관리자만 열고, 인증서는 컨테이너도 읽음" "$(modes /etc/jungmanchoo /etc/jungmanchoo/rds.pem)" "700 644"
pass "3D 몸 폴더는 컨테이너도 읽음" "$(modes /srv/jungmanchoo/photos /srv/jungmanchoo/photos/3d /srv/jungmanchoo/photos/3d/bodies)" "755 755 755"
pass "작업은 바로 실행할 수 있음" "$(modes /srv/jungmanchoo/aws/photos.py /srv/jungmanchoo/aws/env.py /srv/jungmanchoo/aws/idle.sh)" "755 755 755"
pass "타이머가 부르는 파일이 모두 있음" "$(sed -n 's/^\(ExecStart\|EnvironmentFile\)=\([^ ]*\).*/\2/p' /etc/systemd/system/jungmanchoo-small@.service /etc/systemd/system/jungmanchoo-idle.service | xargs ls | wc -l)" 3
pass "스왑을 관리자만 읽게 만들어 켬" "$(cat /fake/swap)-$(modes /swapfile)-$(grep -c swapfile /etc/fstab)" /swapfile-600-1
pass "check가 통과함" "$(run check)-$(said FAIL)" 0-0

before=$(state)
pass "다시 실행해도 그대로임" "$(run photos-bucket)-$(asked 'mkswap\|dpkg')-$(asked 'apt-get install.*--no-upgrade')-$(state)" "0-0-1-$before"
touch /fake/offline
pass "인증서를 못 받으면 쓰던 것을 남김" "$(run photos-bucket)-$(state)" "6-$before"
rm /fake/offline

changed() { echo x >> "$1"; echo "$(run check)-$(said "^FAIL $1\$")-$(said ^FAIL)"; cp -p /fake/kept "$1"; }
for file in /srv/jungmanchoo/compose.aws.yml /srv/jungmanchoo/aws/env.py /srv/jungmanchoo/deploy.sh; do
  cp -p "$file" /fake/kept
  pass "check가 달라진 파일을 알림: $file" "$(changed "$file")" 1-1-1
done
rm /etc/jungmanchoo/rds.pem; : > /etc/jungmanchoo/aws.env
pass "check가 인증서와 버킷이 없는 것을 알림" "$(run check)-$(said '^FAIL /etc/jungmanchoo/\(rds.pem\|aws.env\)')-$(said ^FAIL)" 1-2-2

if [[ $failures -gt 0 ]]; then echo "FAIL ${failures}개"; exit 1; fi
echo "PASS AWS 서버에 설치하기"
