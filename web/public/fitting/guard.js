// 3D 파일이 없거나 3D를 켤 수 없으면 까닭과 상품으로 돌아가는 링크를 보여 준다. 비교 화면 안에 든 아바타 창이면 바깥 화면에 알린다
(() => {
  let done = false, item = new URLSearchParams(location.search).get("item");
  const ok = v => /^[\w-]{1,64}$/.test(v ?? "");
  try { if (ok(item)) sessionStorage.setItem("tal_item", item); else item = sessionStorage.getItem("tal_item"); } catch { /* 저장을 막아 둔 브라우저 */ }
  window.fittingOpened = () => { done = true; };
  window.fittingFailed = () => {
    if (done) return;
    done = true;
    if (parent !== window) return parent.postMessage({ fail: 1 }, location.origin);
    const box = document.createElement("div"), text = document.createElement("p"), link = document.createElement("a");
    box.setAttribute("role", "alert");
    box.style.cssText = "position:fixed;inset:0;z-index:99;display:grid;place-content:center;gap:16px;text-align:center;background:#ece8e1;color:#22242a;font:18px/1.5 system-ui,sans-serif;padding:24px";
    text.textContent = "3D를 불러오지 못했어요"; text.style.margin = 0;
    link.href = ok(item) ? `/products/${item}` : "/"; link.textContent = ok(item) ? "상품으로 돌아가기" : "홈으로 가기"; link.style.color = "inherit";
    box.append(text, link); document.body.append(box);
  };
  addEventListener("error", e => { if (e.target === window || e.target.tagName === "SCRIPT") fittingFailed(); }, true);
  addEventListener("unhandledrejection", () => fittingFailed());
})();
