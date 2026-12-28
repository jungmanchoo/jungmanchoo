#!/usr/bin/env bash
# 폴더의 내용이 올라가 있는 이미지와 다를 때만 새 이미지를 올립니다. CI가 develop에서 부릅니다.
# 사용법: push.sh 이미지 폴더의-번호(git rev-parse HEAD:api)
set -euo pipefail

image=$1 tree=$2
[[ -n $tree ]] || { echo "폴더의 번호가 비어 있습니다."; exit 1; }

# 앞 커밋이 아니라 올라가 있는 이미지와 견준다. 앞 커밋의 CI가 취소됐으면 그 변경은 아직 올라가지 않았다.
# 이미지가 없거나 읽지 못하면 빈 값이 되어 올린다.
published=$(docker buildx imagetools inspect "$image:develop" --format '{{json .Image}}' |
  jq -r '[.. | objects | .["jungmanchoo.tree"]? // empty] | first // ""') || published=
if [[ $published == "$tree" ]]; then
  echo "그대로라 올리지 않습니다: $image ($tree)"
  exit 0
fi
docker push --all-tags "$image"
