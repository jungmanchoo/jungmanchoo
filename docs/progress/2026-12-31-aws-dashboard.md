# 2026-12-31 서버와 트래픽을 한 화면에서 보기

브랜치: `feature/aws-dashboard`

## 한 것
- 알림 7개, 서버의 CPU, 메모리, 디스크, DB, 사이트의 요청과 트래픽을 모은 CloudWatch 대시보드를 만들었습니다. (`deploy/aws/stack.yml`)
- 알림을 더하고 대시보드에 빠뜨리면 실패하는 테스트를 넣었습니다. (`deploy/aws/logs.test.mjs`)

## 준호가 정한 것
- 여러 화면에 흩어진 것을 대시보드 하나로 본다.
