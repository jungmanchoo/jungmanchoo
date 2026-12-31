# 2026-12-31 모든 종류의 사진을 줄이기

브랜치: `feature/photos-png-jpeg`

## 한 것
- S3에 넣은 사진이 WebP, AVIF, SVG가 아니면 모두 WebP와 AVIF로 바꿉니다. `.JPG`처럼 대문자로 적은 이름도 바꿉니다. (`deploy/aws/photos.py`)
- CloudFront가 이 사진들도 AVIF를 받는 브라우저에만 줄인 것을 보냅니다. (`deploy/aws/stack.yml`의 Gate)
- 아이폰 사진(`.heic`)을 열도록 `libheif-plugin-libde265`를 설치합니다. (`deploy/aws/install.sh`)
- 움직이는 GIF는 AVIF로 바꾸면 멈추므로 WebP로 둡니다.

## 준호가 정한 것
- WebP와 AVIF가 아닌 모든 종류를 바꾼다. SVG는 뺀다.

## 하지 않은 것
- 원본은 지우지 않습니다. AVIF를 못 받는 브라우저에 원본을 보냅니다.
- 옛 앱 서버의 `photos.conf`는 고치지 않았습니다. 그 서버는 `.jpg`만 바꿉니다.
