#!/usr/bin/env bash
# AWS 서버(우분투 24.04)에 필요한 프로그램과 배포 파일을 설치합니다. 다시 실행해도 됩니다. 타이머는 켜지 않습니다.
# 사용법: sudo ./install.sh 버킷 | sudo ./install.sh check (서버에 있는 파일이 이 폴더와 같은지 비교)
set -euo pipefail
umask 022
cd "$(dirname "$(readlink -f "$0")")/.."

fail() { echo "$1" >&2; exit 1; }

# 앱 서버에 compose.aws.yml을 두면 80 포트가 밖으로 열린다. AWS가 아니면 아무것도 하지 않는다.
VENDOR_FILE=${VENDOR_FILE:-/sys/class/dmi/id/sys_vendor}
[[ $(cat "$VENDOR_FILE" 2>/dev/null) == "Amazon EC2" ]] || fail "AWS 서버가 아닙니다. 아무것도 바꾸지 않았습니다."
[[ $EUID -eq 0 ]] || fail "sudo로 실행하세요."

REGION=ap-northeast-2
agent=/opt/aws/amazon-cloudwatch-agent
files=(
  "aws/compose.yml /srv/jungmanchoo/compose.aws.yml 644"
  "aws/front.conf /srv/jungmanchoo/front/aws.conf 644"
  "aws/photos.py /srv/jungmanchoo/aws/photos.py 755"
  "aws/env.py /srv/jungmanchoo/aws/env.py 755"
  "aws/idle.sh /srv/jungmanchoo/aws/idle.sh 755"
  "aws/jungmanchoo-idle.service /etc/systemd/system/jungmanchoo-idle.service 644"
  "aws/jungmanchoo-idle.timer /etc/systemd/system/jungmanchoo-idle.timer 644"
  "aws/jungmanchoo-small@.service /etc/systemd/system/jungmanchoo-small@.service 644"
  "aws/jungmanchoo-small@webp.timer /etc/systemd/system/jungmanchoo-small@webp.timer 644"
  "aws/jungmanchoo-small@avif.timer /etc/systemd/system/jungmanchoo-small@avif.timer 644"
  "aws/cloudwatch-agent.json $agent/etc/jungmanchoo.json 644"
)
# 마지막 줄까지 봐서 받다가 잘린 파일을 거른다.
has_certificate() { grep -qs -- '^-----BEGIN CERTIFICATE-----' "$1" && [[ $(tail -n 1 "$1") == "-----END CERTIFICATE-----" ]]; }

if [[ $# -eq 1 && $1 == check ]]; then
  result=0
  check() { if "${@:2}"; then echo "PASS $1"; else echo "FAIL $1"; result=1; fi; }
  ./install.sh check || result=1
  for line in "${files[@]}"; do
    read -r from to _ <<< "$line"
    check "$to" cmp -s "$from" "$to"
  done
  check /etc/jungmanchoo/rds.pem has_certificate /etc/jungmanchoo/rds.pem
  check /etc/jungmanchoo/aws.env grep -qsE '^BUCKET=.+' /etc/jungmanchoo/aws.env
  exit "$result"
fi

[[ $# -eq 1 && $1 =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ ]] || { echo "사용법: $0 버킷 | $0 check" >&2; exit 2; }
bucket=$1
for line in "${files[@]}"; do
  [[ -f ${line%% *} ]] || fail "deploy/${line%% *} 파일이 없습니다. 아무것도 바꾸지 않았습니다."
done

work=$(mktemp -d)
trap 'rm -rf "$work" /etc/jungmanchoo/.rds.pem.new' EXIT
download() { curl -fsS --proto '=https' --retry 3 -o "$2" "$1"; }

export DEBIAN_FRONTEND=noninteractive
# 처음 켠 서버는 스스로 업데이트하느라 apt를 잡고 있을 수 있어 기다린다. 목록을 받을 때는 Lock::Timeout이 듣지 않는다.
for try in {1..30}; do
  apt-get update -q && break
  [[ $try -lt 30 ]] || fail "apt의 목록을 받지 못했습니다. 잠시 뒤 다시 실행하세요."
  sleep 10
done
# --no-upgrade: 다시 실행할 때 Docker가 새 버전으로 바뀌며 켜져 있는 컨테이너를 끄지 않게 한다.
apt-get install -qy --no-upgrade --no-install-recommends -o DPkg::Lock::Timeout=300 \
  ca-certificates curl gnupg docker.io docker-compose-v2 libvips-tools libheif-plugin-aomenc libheif-plugin-libde265 python3-boto3 jq rsyslog

if [[ -z $(swapon --show --noheadings) ]]; then
  (umask 077; fallocate -l 2G /swapfile)
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if [[ ! -x $agent/bin/amazon-cloudwatch-agent-ctl ]]; then
  from=https://amazoncloudwatch-agent-$REGION.s3.$REGION.amazonaws.com
  download "$from/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb" "$work/agent.deb"
  download "$from/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb.sig" "$work/agent.sig"
  download "$from/assets/amazon-cloudwatch-agent.gpg" "$work/agent.gpg"
  # 관리자로 설치하는 파일이라 AWS가 서명한 것인지 본다. 키의 지문은 CloudWatch 문서의 "Verifying the signature of the CloudWatch agent package"에 있다.
  gpg --homedir "$work" --batch --quiet --import "$work/agent.gpg"
  signed=$(gpg --homedir "$work" --batch --status-fd 1 --verify "$work/agent.sig" "$work/agent.deb") || true
  [[ $signed == *"VALIDSIG "*" 937616F3450B7D806CBD9725D58167303B789C72"* ]] || fail "CloudWatch agent의 서명이 맞지 않습니다."
  dpkg -i "$work/agent.deb"
fi

./install.sh

# api는 다른 계정으로 돌면서 bodies를 읽는다(compose.yml의 /models).
install -d -m 755 /srv/jungmanchoo/aws /srv/jungmanchoo/photos /srv/jungmanchoo/photos/3d /srv/jungmanchoo/photos/3d/bodies
for line in "${files[@]}"; do
  read -r from to mode <<< "$line"
  install -m "$mode" "$from" "$to"
done
printf 'BUCKET=%s\nAWS_DEFAULT_REGION=%s\n' "$bucket" "$REGION" > "$work/aws.env"
install -m 644 "$work/aws.env" /etc/jungmanchoo/aws.env

# RDS의 인증서. 컨테이너의 계정도 읽는다. 받다가 끊기거나 다른 것이 오면 쓰던 것을 그대로 둔다.
download "https://truststore.pki.rds.amazonaws.com/$REGION/$REGION-bundle.pem" "$work/rds.pem"
has_certificate "$work/rds.pem" || fail "받은 파일이 RDS의 인증서가 아닙니다."
install -m 644 "$work/rds.pem" /etc/jungmanchoo/.rds.pem.new
mv -T /etc/jungmanchoo/.rds.pem.new /etc/jungmanchoo/rds.pem

systemctl daemon-reload
"$agent/bin/amazon-cloudwatch-agent-ctl" -a fetch-config -m ec2 -c "file:$agent/etc/jungmanchoo.json" -s

cat <<END
AWS 서버에 설치했습니다. 타이머는 켜지 않았습니다. 비밀 값을 받은 뒤 직접 켭니다.
  sudo /srv/jungmanchoo/aws/env.py jungmanchoo $REGION
  sudo systemctl enable --now jungmanchoo-small@webp.timer jungmanchoo-small@avif.timer
  sudo systemctl enable --now jungmanchoo-deploy.timer jungmanchoo-backup.timer
사이트가 열리는 것을 본 뒤, 밤에 쓰지 않으면 멈추게 합니다.
  sudo systemctl enable --now jungmanchoo-idle.timer
END
