/**
 * 팔다리가 카메라 쪽(1)인지 반대쪽(-1)인지 고른다. 앞뒤 값 z가 0 근처에서 떨려도 바뀌지 않는다
 * was: 앞 장면의 방향(처음이면 없음), usual: 똑바로 섰을 때의 방향(허벅지는 앞, 정강이는 뒤), far: 반대쪽으로 볼 만큼 큰 값
 */
export function way(was, z, usual, far) {
  const other = -z * usual;
  if (other > far) return -usual;
  return was === -usual && other > far / 2 ? was : usual;
}
