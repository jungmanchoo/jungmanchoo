"use client";

/** 지금 화면은 그대로 두고 주소의 ? 뒤만 바꾼다. 뒤로 갔을 때 보던 자리를 찾는 이름표(place)는 남긴다. */
export function replaceQuery(params: URLSearchParams) {
  const query = params.size > 0 ? `?${params}` : "";
  // 한 파일짜리 미리보기는 주소를 # 뒤에 적는다.
  const path = process.env.NEXT_PUBLIC_SINGLE_FILE ? window.location.hash.split("?")[0] : window.location.pathname;
  window.history.replaceState({ place: window.history.state?.place }, "", path + query);
  if (process.env.NEXT_PUBLIC_SINGLE_FILE) window.dispatchEvent(new Event("querychange"));
}
