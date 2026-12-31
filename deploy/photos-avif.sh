#!/usr/bin/env bash
# 상품 사진(.jpg)마다 옆에 AVIF(.jpg.avif)를 만듭니다. photos.conf가 AVIF를 받는 브라우저에 이것을 대신 보냅니다.
# 앱 서버는 CPU가 약해서, 사진을 내 컴퓨터로 받아 와서 돌립니다. ImageMagick 7이 필요합니다.
# 사용법: photos-avif.sh 폴더
set -euo pipefail

dir=${1:-}
[[ -d $dir ]] || { echo "사용법: photos-avif.sh 폴더" >&2; exit 2; }
command -v magick >/dev/null || { echo "ImageMagick 7(magick)이 없습니다." >&2; exit 2; }

convert_one() {
  local jpg=$1 avif=$1.avif tmp=$1.avif.$$.tmp
  # 만들 때 사진의 시각을 그대로 옮겨 둔다. 시각이 다르면 사진이 바뀐 것이다.
  if [[ -e $avif && ! $jpg -nt $avif && ! $jpg -ot $avif ]]; then echo same; return; fi
  # 먼저 지운다. 바꾸지 못했을 때 옛 사진이 계속 나가면 안 된다.
  rm -f "$avif"
  # heic:chroma=444: 기본값(420)은 회색 옷이 보랏빛으로 살짝 바뀐다. 용량은 4%쯤 는다.
  # -regard-warnings: 잘린 사진은 경고만 하고 회색으로 채워 만들기 때문에 실패로 본다.
  if ! magick -regard-warnings "$jpg" -auto-orient -quality 60 -define heic:chroma=444 "avif:$tmp" || [[ ! -s $tmp ]]; then
    rm -f "$tmp"; echo "FAIL $jpg"
  elif (($(stat -c %s "$tmp") < $(stat -c %s "$jpg"))); then
    touch -r "$jpg" "$tmp"; mv "$tmp" "$avif"; echo made
  else
    rm "$tmp"; echo bigger
  fi
}
export -f convert_one

results=$(find "$dir" -maxdepth 1 -type f -name '*.jpg' -print0 | xargs -0 -r -P "$(nproc)" -I{} bash -c 'convert_one "$1"' _ {})
[[ -n $results ]] || { echo "FAIL $dir: .jpg가 없습니다." >&2; exit 1; }
count() { grep -c "^$1" <<< "$results" || true; }
failed=$(count FAIL)
grep '^FAIL' <<< "$results" >&2 || true
echo "만듦 $(count made), 그대로 $(count same), JPEG가 더 작음 $(count bigger), 실패 $failed"
[[ $failed == 0 ]]
