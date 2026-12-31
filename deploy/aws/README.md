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

## 팀원 더하기
IAM 사용자를 `TeamGroup` 출력에 나온 그룹에 넣습니다. DB 열기, 로그 보기, 3D 파일 올리기만 됩니다. 다른 그룹이나 정책에 권한이 더 있으면 그 권한도 그대로 남으니 함께 봅니다.

팀원은 [Session Manager 플러그인](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html)을 설치하고 DB를 엽니다. 켜 둔 동안 자기 컴퓨터의 15432 포트가 팀 DB입니다.

```bash
aws ssm start-session --region ap-northeast-2 --target 서버-번호 --document-name DbDoor-출력의-이름
```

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
node --test deploy/aws/gate.test.mjs   # 비밀번호와 사진 고르기
uvx cfn-lint -r ap-northeast-2 -t deploy/aws/stack.yml
aws cloudformation validate-template --template-body file://deploy/aws/stack.yml
```

`cfn-lint`의 `W1030`은 `CertificateArn`의 기본값이 비어 있어서 나옵니다. `SiteName`을 적으면 `CertificateArn`도 적어야 만들어집니다.
