#!/usr/bin/env bash
# 상품 사진(.jpg) 옆에 WebP나 AVIF를 만듭니다. photos.conf가 받을 수 있는 브라우저에 JPEG 대신 보냅니다.
# webp는 1분마다 돌며 새 사진을 바로 바꾸고, avif는 새벽에 돌며 WebP를 AVIF로 바꿉니다. 순서는 docs/specs/photo-formats.md에 있습니다.
# 사용법: photos-convert.sh webp|avif 폴더. ALL_FRAMES=1이면 움직이는 GIF의 모든 장면을 담습니다(aws/photos.py가 씁니다).
set -euo pipefail

mode=${1:-} dir=${2:-}
case $mode in
  webp) options=Q=80 ;;
  # subsample_mode=off: 색을 줄여 담으면 회색 옷이 보랏빛으로 살짝 바뀐다.
  avif) options=Q=60,subsample_mode=off ;;
  *) dir= ;;
esac
[[ -d $dir ]] || { echo "사용법: photos-convert.sh webp|avif 폴더" >&2; exit 2; }
load=fail_on=truncated${ALL_FRAMES:+,n=-1}
command -v vips >/dev/null || { echo "vips가 없습니다. libvips-tools를 설치하세요." >&2; exit 2; }
cd "$dir"
shopt -s nullglob

# 만든 파일의 시각은 JPEG와 같다. 다르거나 JPEG가 없으면 옛 사진이다.
for copy in *.jpg.webp *.jpg.avif; do
  jpg=${copy%.*}
  [[ -e $jpg && ! $copy -nt $jpg && ! $copy -ot $jpg ]] || rm -f -- "$copy"
done
for webp in *.jpg.webp; do [[ ! -e ${webp%.webp}.avif ]] || rm -f -- "$webp"; done

made=0 failed=0 tmp=.converting.$mode
trap 'rm -f "$tmp" "$tmp.time"' EXIT
for jpg in *.jpg; do
  if [[ -e $jpg.avif || -e $jpg.$mode ]]; then continue; fi
  # 만드는 동안 사진이 바뀌면 시각이 달라져서 다음에 다시 만든다.
  touch -r "./$jpg" "$tmp.time"
  if vips autorot "./$jpg[$load]" "$tmp[$options]"; then
    touch -r "$tmp.time" "$tmp"
    mv -- "$tmp" "$jpg.$mode"
    [[ $mode == webp ]] || rm -f -- "$jpg.webp"
    made=$((made + 1))
  else
    echo "FAIL $jpg: ${mode}로 바꾸지 못했습니다." >&2
    failed=$((failed + 1))
  fi
done
[[ $made == 0 ]] || echo "$mode ${made}장을 만들었습니다."
[[ $failed == 0 ]]
