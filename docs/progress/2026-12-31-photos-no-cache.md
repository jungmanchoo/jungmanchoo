# 2026-12-31 개발하는 동안 사진과 3D 파일을 매번 새로 확인하기

브랜치: `feature/photos-no-cache`

## 까닭
`/photos/`의 답에 `Cache-Control`이 없어서 브라우저가 보관할 시간을 스스로 정했습니다. 오래된 파일일수록 길게 보관해서, 같은 이름으로 덮어써도 옛것이 보일 수 있었습니다.

## 한 것
- CloudFront가 `/photos/`의 답에 `Cache-Control: no-cache`를 붙입니다. (`deploy/aws/stack.yml`의 `PhotosFresh`)
- CloudFront가 1분 동안 보관하던 것을 매번 S3에 묻게 바꿨습니다. (`PhotosCache`)

## 준호가 정한 것
- 지금은 개발하는 중이라 캐시를 거치지 않게 한다.

## 고른 까닭
- **`no-store`가 아니라 `no-cache`:** 둘 다 늘 새것이 보입니다. `no-store`는 바뀌지 않은 3D 파일까지 열 때마다 다시 받아 트래픽이 늘어납니다.
- **`/_next/static/`은 그대로:** 내용이 바뀌면 파일 이름도 바뀌어서 옛것이 보이지 않습니다.

## 확인
- `node --test deploy/aws/gate.test.mjs`가 통과했습니다. 고치기 전의 `stack.yml`로는 실패합니다.
- AWS에 적용했습니다. 바뀐 자원은 `PhotosCache`, `PhotosFresh`, `Site` 셋이고 서버, DB, 버킷은 그대로입니다. 적용한 뒤 CloudFront의 설정에서 보관 시간 0초와 `no-cache`를 확인했습니다.

## 확인하지 못한 것
- 비밀번호를 넣고 들어간 브라우저에서 응답 헤더와 304를 보는 것
