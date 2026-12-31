# 2026-12-31 팀원이 옷 사진도 S3에 올리게 하기

브랜치: `feature/aws-team-photos`

## 한 것
- 팀원 그룹이 S3에서 보고, 넣고, 덮어쓸 수 있는 폴더를 `original/photos/3d/`에서 `original/photos/`로 넓혔습니다. (`deploy/aws/stack.yml`)
- 이 폴더 밖으로 넓어지면 실패하는 테스트를 넣었습니다. (`deploy/aws/gate.test.mjs`)
- 올리는 방법을 적었습니다. (`deploy/aws/README.md`)

## 준호가 정한 것
- 팀원은 옷 사진도 S3에 올릴 수 있다. (D-aws-06) 지우기는 그대로 막아 둡니다.

## 확인하지 못한 것
- 팀원이 자기 계정으로 진짜로 올리는 것
