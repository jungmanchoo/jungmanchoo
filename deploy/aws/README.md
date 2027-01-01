# AWS 자원 (deploy/aws)

팀 서버를 AWS에 만드는 파일입니다. 무엇을 왜 이렇게 두는지는 [`docs/specs/aws.md`](../../docs/specs/aws.md)에 있습니다. 관리자가 자기 컴퓨터에서 AWS CLI로 실행하고, 만들면 요금이 나갑니다.

레포가 공개라서 계정 번호, 주소, 비밀번호를 여기에 적지 않습니다. 아래의 `파라미터.json`도 레포 밖에 둡니다.

## 만들기
모든 명령은 서울 리전에서 합니다. 셸을 새로 열면 `export AWS_REGION=ap-northeast-2`부터 합니다. 스택 이름은 `jungmanchoo`입니다. 이름을 바꾸면 Parameter Store의 폴더와 로그의 이름도 바뀝니다.

1. 우분투 24.04의 이미지 번호를 찾아 `파라미터.json`에 적습니다. 번호를 바꾸면 서버가 새로 만들어지므로, 한 번 정하면 그대로 둡니다.

   ```bash
   aws ssm get-parameter --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id --query Parameter.Value --output text
   ```

   ```json
   [{ "ParameterKey": "ImageId", "ParameterValue": "ami-..." }]
   ```

2. 무엇이 만들어지는지 보고 만듭니다.

   ```bash
   aws cloudformation create-change-set --stack-name jungmanchoo --change-set-name first --change-set-type CREATE \
     --template-body file://deploy/aws/stack.yml --parameters file://파라미터.json --capabilities CAPABILITY_IAM
   aws cloudformation wait change-set-create-complete --stack-name jungmanchoo --change-set-name first
   aws cloudformation describe-change-set --stack-name jungmanchoo --change-set-name first --query 'Changes[].ResourceChange.[Action,Replacement,LogicalResourceId]' --output table
   aws cloudformation execute-change-set --stack-name jungmanchoo --change-set-name first
   aws cloudformation wait stack-create-complete --stack-name jungmanchoo   # 15분쯤
   aws cloudformation update-termination-protection --stack-name jungmanchoo --enable-termination-protection
   ```

   만들다 실패하면 서버와 DB의 삭제 방지 때문에 되돌리기도 멈추고(`ROLLBACK_FAILED`) 요금이 계속 나갑니다. 아래 "지우기"의 순서로 지우고 다시 만듭니다.

3. CloudFront가 서버에 들어오게 엽니다. 이 그룹은 2번에서 AWS가 만들기 때문에 나중에 적습니다. 적기 전에는 아무도 서버에 닿지 못합니다.

   ```bash
   aws ec2 describe-security-groups --filters Name=group-name,Values=CloudFront-VPCOrigins-Service-SG Name=vpc-id,Values=VpcId-출력 --query 'SecurityGroups[].GroupId' --output text
   ```

   `파라미터.json`에 `CloudFrontGroupId`를 더하고 아래 "고치기"를 합니다.

4. 비밀번호를 정합니다. 정하기 전에는 누구에게나 401입니다. 아래 "비밀번호 바꾸기"와 같습니다.

## 서버에 설치하기
비밀 값은 관리자의 컴퓨터에서 Parameter Store에 넣습니다. 이름은 `api.env`, `clerk.env`, `backup.env`, `alert.env`만 되고, 파일의 내용을 통째로 넣습니다(4KB까지). 무엇을 적는지는 [`deploy/README.md`](../README.md)의 "서버에 설치하기"와 같습니다. 넣은 뒤에는 컴퓨터의 파일을 지웁니다.

```bash
aws ssm put-parameter --name /jungmanchoo/env/api.env --type SecureString --overwrite --value file://api.env
```

`aws ssm start-session --target 서버-번호`로 서버에 들어가 설치합니다. 버킷의 이름은 `PhotosBucket` 출력에 있습니다.

```bash
cd ~ && git clone --depth 1 https://github.com/jungmanchoo/jungmanchoo.git && cd jungmanchoo/deploy/aws
sudo ./install.sh 버킷   # 프로그램, 스왑, 배포 파일, RDS 인증서, 로그 보내기
sudo ./install.sh check  # 서버의 파일이 이 폴더와 같은지 비교
sudo /srv/jungmanchoo/aws/env.py jungmanchoo ap-northeast-2   # 비밀 값을 /etc/jungmanchoo로. 바뀐 파일의 이름만 나옵니다
```

- AWS 서버가 아니면 `install.sh`는 아무것도 하지 않고 멈춥니다. 앱 서버에 `compose.aws.yml`이 놓이면 80 포트가 열리기 때문입니다.
- 이 폴더를 고쳤으면 새 코드를 받아 `install.sh`를 다시 실행합니다. 이미 깔린 프로그램은 새 버전으로 바꾸지 않습니다. `front.conf`를 고쳤으면 [`deploy/README.md`](../README.md)의 "앞단 설정 바꾸기"도 합니다. 거기서 `front`를 다시 만들 때는 `-f /srv/jungmanchoo/compose.aws.yml`을 더합니다. 빠뜨리면 80 포트가 닫힙니다.
- 비밀 값을 바꿨으면 Parameter Store에 다시 넣고, `env.py`를 실행하고, `sudo /srv/jungmanchoo/deploy.sh restart api`처럼 그 서비스를 다시 켭니다. Parameter Store에서 지운 파일은 서버에 그대로 남습니다.

타이머는 켜지 않습니다. 옮길 준비가 되면 직접 켭니다. 앱 서버의 `jungmanchoo-photos@` 타이머는 여기서 켜지 않습니다.

```bash
sudo systemctl enable --now jungmanchoo-small@webp.timer jungmanchoo-small@avif.timer   # S3의 사진과 3D 파일 줄이기
sudo systemctl enable --now jungmanchoo-deploy.timer jungmanchoo-backup.timer   # 자동 배포와 DB 백업
```

## 고치기
`Server`, `Db`, `Photos`의 줄에 `True`나 `Conditional`, `Remove`가 있으면 실행하지 않습니다. 그 자원을 지우거나 새로 만들 수 있다는 뜻입니다. 서버의 디스크를 늘릴 때는 이 파일 대신 `aws ec2 modify-volume`을 씁니다.

```bash
aws cloudformation create-change-set --stack-name jungmanchoo --change-set-name 이름 --template-body file://deploy/aws/stack.yml --parameters file://파라미터.json --capabilities CAPABILITY_IAM
aws cloudformation wait change-set-create-complete --stack-name jungmanchoo --change-set-name 이름
aws cloudformation describe-change-set --stack-name jungmanchoo --change-set-name 이름 --query 'Changes[].ResourceChange.[Action,Replacement,LogicalResourceId]' --output table
aws cloudformation execute-change-set --stack-name jungmanchoo --change-set-name 이름
aws cloudformation wait stack-update-complete --stack-name jungmanchoo
```

## 비밀번호 바꾸기
바꾸면 몇 초 안에 옛 비밀번호로는 들어가지 못합니다. 사용자 이름은 `team`입니다. 틀린 횟수를 막지 않으므로 짧은 비밀번호를 직접 짓지 않고 만들어 씁니다. 화면에 한 번 나옵니다.

```bash
store=$(aws cloudformation describe-stacks --stack-name jungmanchoo --query "Stacks[0].Outputs[?OutputKey=='PasswordStore'].OutputValue" --output text)
password=$(openssl rand -base64 18) && echo "$password"
etag=$(aws cloudfront-keyvaluestore describe-key-value-store --kvs-arn "$store" --query ETag --output text)
aws cloudfront-keyvaluestore put-key --kvs-arn "$store" --if-match "$etag" --key basic --value "$(printf 'team:%s' "$password" | base64 | tr -d '\n')"
```

## 서버 멈추고 켜기
매일 10시부터 23시까지는 켜 둡니다. 23시에 백업과 사진 줄이기를 하고, 자정부터는 사이트 접속과 팀원의 DB 접속이 모두 1시간 없으면 멈춥니다. 아침 9시 55분에 다시 켜집니다.

서버가 멈춰 있을 때 비밀번호를 아는 사람이 사이트에 들어오면 저절로 켜집니다. "서버를 켜는 중입니다"가 나오고, 켜지면 보려던 화면으로 넘어갑니다. 2027-01-01에 한 번 재니 켜지는 데 16초 걸렸습니다. 어떻게 움직이는지는 [`docs/specs/aws-idle-stop.md`](../../docs/specs/aws-idle-stop.md)에 있습니다.

발표하는 날처럼 밤에도 켜 둬야 하면 서버에서 자동 멈춤을 끕니다. 전날 미리 끄고, 서버가 켜져 있는지 봅니다. 끈 것은 서버를 다시 켜도 그대로입니다.

```bash
sudo systemctl disable --now jungmanchoo-idle.timer  # 끄기
sudo systemctl enable --now jungmanchoo-idle.timer   # 다시 켜기
sudo /srv/jungmanchoo/aws/idle.sh check              # 지금 켜 두는 까닭 보기. 멈추지는 않습니다
sudo journalctl -t jungmanchoo-idle --since yesterday  # 언제 왜 켜 두거나 멈췄는지
```

`FAIL`로 시작하는 까닭이 나오면 쓰는 사람이 있는지 확인하지 못한 것입니다. 고칠 때까지 멈추지 않습니다. `접속이 기록되지 않음`이면 [`deploy/README.md`](../README.md)의 "앞단 설정 바꾸기"를 합니다.

관리자가 직접 멈추고 켤 때는 아래를 씁니다. 배포나 백업이 도는 동안에는 멈추지 않습니다. 멈춰 둬도 누가 사이트에 들어오면 켜집니다.

```bash
aws ec2 stop-instances --instance-ids 서버-번호
aws ec2 start-instances --instance-ids 서버-번호
```

- **DB가 열리지 않으면** 서버가 멈춘 것일 수 있습니다. DB도 이 서버를 거쳐 엽니다. 사이트에 들어가 켜진 것을 보고 다시 엽니다.
- **켜지지 않으면** AWS에 빈 서버가 없는 것일 수 있습니다(`InsufficientInstanceCapacity`). 멈춘 서버는 자리를 맡아 두지 않습니다. 몇 분 뒤 다시 켜 보고, 급하면 `aws ec2 modify-instance-attribute --instance-id 서버-번호 --instance-type m7i.large`로 종류를 바꿔 켭니다. 이 종류는 더 비싸니, 나중에 서버를 멈추고 `stack.yml`에 적힌 `m7i-flex.large`로 되돌립니다.
- 멈춰 있는 동안 `develop`에 합친 것과 S3에 올린 사진은 다음에 켜졌을 때 반영됩니다. 그동안 kjg-t1의 "배포" 화면에는 "소식 없음"으로 나옵니다.
- 껄룩이와 나누던 대화는 서버를 멈추면 사라집니다. 배포할 때와 같습니다.
- 켜는 함수의 기록은 CloudWatch의 로그 그룹 `/jungmanchoo/waker`에 14일 동안 있습니다.

## 팀원 더하기
IAM 사용자를 `TeamGroup` 출력에 나온 그룹에 넣습니다. DB 열기, 로그 보기, 옷 사진과 3D 파일 올리기만 됩니다. 다른 그룹이나 정책에 권한이 더 있으면 그 권한도 그대로 남으니 함께 봅니다.

팀원은 AWS CLI를 설치하고 `aws login`으로 들어옵니다. 액세스 키는 만들지 않습니다. 먼저 AWS 콘솔의 "보안 자격 증명"에서 2단계 인증을 켭니다. 등록하다 취소했으면 기기 이름을 다르게 적습니다. 같은 이름은 관리자가 지워야 다시 쓸 수 있습니다. 관리자는 `aws iam list-mfa-devices --user-name 이름`으로 켰는지 봅니다.

DB를 열려면 [Session Manager 플러그인](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html)을 설치하고 아래를 실행합니다. 켜 둔 동안 자기 컴퓨터의 15432 포트가 팀 DB입니다.

```bash
aws ssm start-session --region ap-northeast-2 --target 서버-번호 --document-name DbDoor-출력의-이름
```

옷 사진은 `original/photos/`에, 3D 파일은 `original/photos/3d/`에 올립니다. 보고, 넣고, 덮어쓸 수 있지만 지우지는 못합니다. 지울 것은 관리자에게 말합니다. 덮어쓴 파일의 이전 버전은 30일 동안 남습니다. 버킷 이름은 `PhotosBucket` 출력에 있습니다.

```bash
aws s3 cp 사진.jpg s3://버킷-이름/original/photos/
```

바로 아래에 넣은 사진은 1분쯤 뒤 WebP로, 그날 밤 23시 10분에 AVIF로 바뀝니다. 주소는 올린 이름 그대로입니다. WebP, AVIF, SVG로 올린 것은 그대로 나가고, 나머지 종류는 모두 바뀝니다(목록은 `photos.py`의 `IMAGES`). 움직이는 GIF는 WebP로만 바꿔 움직임을 남깁니다. 움직이는 PNG는 멈춘 사진이 됩니다. `.heic`와 `.tif`처럼 브라우저가 못 여는 종류는 바뀐 뒤부터 보이고, AVIF를 못 받는 옛 브라우저에서는 보이지 않습니다. 깨졌거나, 한 변이 16,383픽셀을 넘거나, 너무 긴 GIF는 바꾸지 못하니 고쳐서 같은 이름으로 다시 올립니다. 그대로 두면 1분마다 실패합니다.

같은 이름으로 덮어쓴 파일은 1분쯤 뒤부터 새로고침하면 새것이 보입니다. 그동안은 전에 줄여 둔 것이 나갈 수 있습니다. 브라우저 캐시를 지울 필요는 없습니다.

사진을 올려도 상품에 저절로 붙지 않습니다. DB의 `product_images`에 `/photos/사진.jpg`를 적어야 화면에 나옵니다.

## 로그와 알람
서버의 CloudWatch agent(`cloudwatch-agent.json`)가 `web`, `api`, `clerk`, `body-3d`, `deploy`, `backup`, `small`(사진 줄이기)의 로그를 `/jungmanchoo/이름`에 보내고 14일 동안 둡니다. 디스크와 메모리를 쓴 비율은 5분마다 보냅니다. agent 설정에는 `jungmanchoo`가 적혀 있어, 스택 이름을 바꾸면 이 파일도 고칩니다.

팀원은 자기 컴퓨터에서 봅니다. `--follow`를 붙이면 새 줄이 계속 나옵니다.

```bash
aws logs tail /jungmanchoo/api --region ap-northeast-2 --since 1h
```

관리자는 AWS 콘솔의 CloudWatch → 대시보드 → `jungmanchoo`에서 알림, 서버, DB, 트래픽을 한 화면으로 봅니다. 팀원 그룹에는 이 화면을 보는 권한이 없습니다. 대시보드도 알림처럼 `AlertEmail`을 적었을 때만 만들고, 계정에서 세 개까지 무료입니다.

알림을 받으려면 관리자가 `파라미터.json`에 `{ "ParameterKey": "AlertEmail", "ParameterValue": "받는 주소" }`를 더하고 "고치기"를 합니다. 그 주소로 온 "AWS Notification - Subscription Confirmation" 메일에서 **Confirm subscription을 눌러야** 알림이 옵니다. 예산 메일은 누르지 않아도 옵니다. 주소를 비우면 알림과 예산을 만들지 않습니다.

| 알림 | 언제 |
|---|---|
| 디스크 | 루트 디스크를 80% 넘게 씀 |
| 메모리 | 90% 넘게 15분 |
| 서버 | EC2 상태 확인이 3분 실패하거나, 서버가 켜져 있는데 디스크 지표가 30분쯤 끊김(agent가 멈춤) |
| 사이트 | `web`, `api`, `clerk`, `body-3d` 가운데 답하지 않는 것이 있거나 배포가 실패하는 일이 20분 가운데 15분쯤 이어짐 |
| 켜기 | 멈춘 서버를 켜지 못함 |
| DB | 남은 공간이 4GB 아래 |
| 쇼핑몰 서버 | `api`의 로그에 `ERROR`가 나옴. DB가 끊긴 것도 이것으로 앎. 체형 서버가 꺼졌을 때 손님이 사진을 재도 옴. `api`가 아예 꺼진 것은 배포 알림이 알림 |
| 사진 줄이기 | 로그에 `FAIL`로 시작하는 줄이 나옴. 다른 까닭으로 작업이 죽는 것은 알리지 않음 |
| 예산 | 계정 전체의 한 달 비용이 150달러의 80%, 100%를 넘음. 크레딧을 빼기 전의 값 |

agent를 켜기 전에는 30분쯤 뒤에 "디스크 지표가 끊김"이 한 번 옵니다.

알리지 못하는 것도 있습니다.
- 서버가 멈춘 것. 일부러 멈춘 것과 AWS의 사정으로 멈춘 것을 가리지 못합니다. 누가 사이트에 들어오면 켜집니다.
- 서버는 정상인데 CloudFront가 닿지 못하거나 `front.conf`가 잘못돼 사이트가 열리지 않는 것
- 자동 배포 타이머를 꺼 둔 동안 사이트가 죽은 것. 사이트에 물어보는 일을 `deploy.sh`가 하기 때문입니다.
- 켜 달라는 요청은 받아들여졌는데 서버가 곧 다시 멈추거나, 켜는 함수가 돌지 못한 것. 손님의 화면에 10분 뒤 관리자에게 알리라고 나옵니다.
- 배포가 멈춘 채 끝나지 않는 것. 20분 뒤 시간이 다 돼 끊기면 kjg-t1에는 실패로 나오지만 메일은 오지 않습니다.

요금은 서울 리전에서 지표 하나에 한 달 0.30달러, 알람 하나에 0.10달러, 로그는 받을 때 GB에 0.76달러입니다(2026-12-31 [AWS 가격표](https://aws.amazon.com/cloudwatch/pricing/)). 여기서는 지표 2개(사진 실패, `api` 오류, 사이트나 켜기의 실패가 있던 시간에는 6개까지)와 알람 9개라, 무료 범위(지표 10개, 알람 10개, 로그 5GB)를 다른 데서 쓰지 않으면 0달러이고 무료 범위가 없어도 한 달 2.8달러에 로그 값을 더한 정도입니다. 알림 메일과 작업이 없는 예산은 이 규모에서 무료입니다.

## 지우기
DB와 버킷에는 손님의 값과 사진이 있습니다. 스택을 지워도 DB는 마지막 스냅샷이, 버킷은 그대로 남습니다. 남은 스냅샷과 버킷은 직접 지울 때까지 요금이 나갑니다. 삭제 방지 셋을 먼저 풉니다.

```bash
aws cloudformation update-termination-protection --stack-name jungmanchoo --no-enable-termination-protection
aws ec2 modify-instance-attribute --instance-id 서버-번호 --no-disable-api-termination
aws rds modify-db-instance --db-instance-identifier DbId-출력 --no-deletion-protection --apply-immediately
aws rds wait db-instance-available --db-instance-identifier DbId-출력
aws cloudformation delete-stack --stack-name jungmanchoo
```

## 확인
```bash
node --test deploy/aws/gate.test.mjs   # 비밀번호와 사진 고르기, 켜는 화면
python3 deploy/aws/env_test.py         # 비밀 값을 파일로 옮기기
python3 deploy/aws/waker_test.py       # 멈춘 서버를 켜는 함수
bash deploy/aws/idle.test.sh           # 쓰지 않을 때 멈추기. 이 컴퓨터를 끄지 않음
bash deploy/aws/install.test.sh        # 설치. 우분투 컨테이너 안에서 합니다
node --test deploy/aws/logs.test.mjs   # 로그, 지표, 서버의 쓰기 권한
uvx cfn-lint -r ap-northeast-2 -t deploy/aws/stack.yml
aws cloudformation validate-template --template-body file://deploy/aws/stack.yml
```

`cfn-lint`의 `W1030`은 `CertificateArn`의 기본값이 비어 있어서 나옵니다. `SiteName`을 적으면 `CertificateArn`도 적어야 만들어집니다.
