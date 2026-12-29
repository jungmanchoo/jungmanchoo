const files = ["mp/vision_bundle.mjs", "mp/vision_wasm_internal.js", "mp/vision_wasm_internal.wasm", "pose_landmarker_full.task", "hand_landmarker.task"];
let isAsked = false;

/** 웹캠에서 몸과 손을 읽는 파일(압축 전 약 27MB)을 뒤에서 미리 받아 둔다. 받은 파일은 브라우저가 기억해서 웹캠 화면이 다시 받지 않는다. 휴대폰과 데이터 절약 모드에서는 받지 않는다. */
export async function preloadCamera() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (isAsked || connection?.saveData || matchMedia("(pointer:coarse)").matches) return;
  isAsked = true;
  // 몸을 읽는 파일부터 하나씩 받는다. 못 받아도 웹캠 화면이 다시 받으므로 여기서는 알리지 않는다.
  for (const file of files) await fetch(`/photos/3d/vendor/${file}`, { priority: "low" }).then((answer) => answer.arrayBuffer()).catch(() => null);
}
