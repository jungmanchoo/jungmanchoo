/* 상품 화면(/products/...)에 끼워 넣었을 때만 쓰는 손님용 차림. 처음에는 아바타, 이 사이즈가 맞는지, 자주 쓰는 동작만 보이고 나머지는 접어 둔다.
   기능은 하나도 지우지 않는다. 원래 단추를 그대로 두고 대신 눌러 준다. 이 파일을 주소로 바로 열면 아무 일도 하지 않는다. */
(() => {
  const root = document.documentElement;
  try { if (top === self || !top.location.pathname.startsWith("/products/")) return; } catch { return; }
  // 비교 화면 안의 아바타 창: 옆에 붙는 cm 표시는 아래 칸의 글과 같은 말이라 "자세히 보기"에서만 보인다
  if (root.classList.contains("em")) {
    const outer = parent.document.documentElement, calm = () => root.classList.toggle("calm", outer.classList.contains("guest") && !outer.classList.contains("deep"));
    new MutationObserver(calm).observe(outer, { attributes: true, attributeFilter: ["class"] });
    return calm();
  }
  root.classList.add("guest");

  const $ = (id) => document.getElementById(id);
  const make = (tag, props = {}, ...children) => { const made = Object.assign(document.createElement(tag), props); made.append(...children); return made; };
  const watch = (target, options, run) => { new MutationObserver(run).observe(target, options); run(); };
  const press = (button, on) => { if (button.getAttribute("aria-pressed") !== String(on)) button.setAttribute("aria-pressed", on); };

  // ---------- 웹캠 화면 ----------
  function webcam() {
    const isCamera = () => document.body.classList.contains("mirror");
    const close = () => { $("panel").hidden = true; };

    // 위: 보는 방법 세 가지
    const avatar = make("button", { type: "button", textContent: "아바타로 보기", onclick: () => { if (isCamera()) $("moveb").click(); else close(); } });
    $("start").textContent = "카메라로 입어 보기";
    $("follow").textContent = "내 동작 따라 하기";
    $("bar").prepend(avatar);

    // 아래: 자주 쓰는 동작. 나머지 동작과 옷은 단추를 눌러야 나온다
    const quick = make("div", { id: "quick" });
    quick.setAttribute("role", "group");
    quick.setAttribute("aria-label", "동작과 옷");
    const moves = ["stand", "walk", "sit"].map((name) => {
      const own = $("poses").querySelector(`[data-p=${name}]`);
      const button = make("button", { type: "button", textContent: own.textContent, onclick: () => { if (own.getAttribute("aria-pressed") !== "true") own.click(); } });
      quick.append(button);
      return [own, button];
    });
    const moreMoves = make("button", { type: "button", textContent: "더 보기", onclick: () => $("moveb").click() });
    const moreClothes = make("button", { type: "button", textContent: "다른 옷", onclick: () => $("pickb").click() });
    quick.append(moreMoves, moreClothes);
    document.body.append(quick);

    // 접어 둔 것: 다른 동작, 장소, 조명, 조이는 곳
    const fold = (title, ...inside) => make("details", { className: "fold" }, make("summary", { textContent: title }), ...inside);
    const light = $("glow").parentElement;
    for (const heading of $("moves").querySelectorAll("b.h")) heading.remove();
    const other = fold("다른 동작", $("poses"));
    const feel = $("feelBox");
    feel.open = false;
    feel.className = "fold";
    feel.querySelector("summary").textContent = "조이는 곳을 색으로 보기";
    $("moves").prepend(other, fold("장소", $("rooms")), fold("조명", light), feel);
    const title = make("b");
    $("panel").prepend(make("div", { id: "panelTop" }, title, make("button", { type: "button", textContent: "닫기", onclick: close })));
    $("home").textContent = "다른 체형으로 보기";
    $("items").before($("home"));

    // 오른쪽 위: 이 사이즈가 맞는지
    const head = make("summary"), body = make("div"), link = make("a", { textContent: "사이즈끼리 견주기" });
    const card = make("details", { id: "answer", open: innerWidth > 760, hidden: true }, head, body, make("details", { className: "fold" }, make("summary", { textContent: "자세한 치수" }), $("info")), link);
    document.body.append(card);
    const josa = (word, a, b) => word + ((word.charCodeAt(word.length - 1) - 44032) % 28 ? a : b);
    const answer = () => {
      const row = document.querySelector('#items [aria-label="고른 상의 사이즈"],#items [aria-label="고른 하의 사이즈"]');
      const note = document.querySelector("#items .why");
      const cells = [...$("info").querySelectorAll("tr")].slice(1).map((line) => [...line.children].map((cell) => cell.textContent));
      card.hidden = !row && !cells.length;
      if (card.hidden) return;
      const sizes = row ? [...row.querySelectorAll("button:not([data-k=tuck])")] : [];
      const size = sizes.find((button) => button.getAttribute("aria-pressed") === "true")?.textContent ?? "";
      const words = (note?.querySelector("b")?.textContent ?? "").replace(size, "").split("·").map((word) => word.trim()).filter(Boolean);
      const isBest = words.includes("추천"), fit = words.find((word) => word !== "추천") ?? "";
      const stretches = /늘어나는 옷/.test($("info").textContent);
      const lines = cells.filter(([part]) => part !== "허벅지").map(([part, , , ease]) => {
        const cm = Math.round(Math.abs(Number(ease)));
        if (stretches && Number(ease) < 0) return "몸에 붙게 늘려 입는 옷이에요";
        return cm < 1 ? `${josa(part, "이", "가")} 딱 맞아요` : `${josa(part, "이", "가")} ${cm}cm쯤 ${Number(ease) > 0 ? "남아요" : "작아요"}`;
      });
      const hem = $("info").textContent.match(/바지: 발목뼈보다 (\d+)cm (깁|짧)/);
      if (hem) lines.push(`바지가 발목보다 ${hem[1]}cm ${hem[2] === "깁" ? "길어요" : "짧아요"}`);
      const advice = [...(note?.querySelectorAll("li") ?? [])].map((line) => line.textContent).filter((line) => /추천 사이즈|입을 수 있는 사이즈|맞는 사이즈|흘러내릴/.test(line)).sort((a, b) => Number(/사이즈/.test(b)) - Number(/사이즈/.test(a)));
      const height = $("items").querySelector("strong")?.textContent.match(/\d{3}/)?.[0];
      head.replaceChildren(make("strong", { textContent: size && size !== "예시" ? `${size} 사이즈` : "입은 결과" }), ...(fit ? [make("span", { textContent: fit })] : []), ...(isBest ? [make("em", { textContent: "추천" })] : []));
      const own = note?.querySelector(".cmp");
      link.hidden = !own || sizes.length < 2;
      if (own) link.href = own.href;
      body.replaceChildren(
        ...(sizes.length > 1 ? [make("div", { className: "sizes" }, ...sizes.map((own) => { const button = make("button", { type: "button", textContent: own.textContent, onclick: () => own.click() }); press(button, own.getAttribute("aria-pressed") === "true"); return button; }))] : []),
        make("ul", {}, ...[...new Set([...advice, ...lines])].map((line) => make("li", { textContent: line }))),
        make("small", { textContent: height ? `키 ${height}cm 아바타에게 입힌 결과예요` : "아바타에게 입힌 결과예요" }));
    };
    watch($("items"), { childList: true }, answer);
    watch($("info"), { childList: true }, answer);

    let wasCamera = false;
    const show = () => {
      press(avatar, !isCamera());
      for (const [own, button] of moves) press(button, own.getAttribute("aria-pressed") === "true");
      const open = !$("panel").hidden, isClothes = open && !$("items").hidden;
      press(moreMoves, open && !isClothes);
      press(moreClothes, isClothes);
      const name = isClothes ? "다른 옷" : "더 보기";
      if (title.textContent !== name) title.textContent = name;
      if ($("home").hidden === isClothes) $("home").hidden = !isClothes;
      // 카메라를 켜면 내 모습을 가리지 않게 접는다
      if (isCamera() !== wasCamera) { wasCamera = isCamera(); card.open = !wasCamera && innerWidth > 760; }
    };
    watch(document.body, { attributes: true, subtree: true, attributeFilter: ["class", "hidden", "aria-pressed"] }, show);
  }

  // ---------- 비교 화면 ----------
  function compare() {
    const tab = (name) => document.querySelector(`#tabs [data-m=${name}]`);
    tab("all").textContent = "추천";
    tab("size").textContent = "치수";
    tab("feel").textContent = "착용감";
    $("tabs").prepend(tab("all"));
    document.querySelector("#go [data-go=wear]").textContent = "카메라로 입어 보기";
    document.querySelector("#go [data-go=follow]").textContent = "내 동작 따라 하기";

    // 동작은 넷만 먼저 보인다
    const first = ["", "walk", "sit", "stairs"], acts = $("acts");
    const rest = make("button", { type: "button", textContent: "다른 동작", id: "restActs", onclick: () => { acts.classList.toggle("all"); rest.textContent = acts.classList.contains("all") ? "접기" : "다른 동작"; } });
    const setActs = () => {
      if (!acts.children.length || rest.isConnected) return;
      for (const name of first) { const button = acts.querySelector(`[data-a="${name}"]`); button.classList.add("first"); acts.append(button); }
      for (const button of acts.querySelectorAll("button:not(.first)")) acts.append(button);
      acts.after(rest);
    };
    watch(acts, { childList: true }, setActs);

    // 치수와 착용감 탭, 단위가 붙은 숫자는 "자세히 보기"를 눌러야 나온다
    const deep = make("button", { type: "button", id: "deep", textContent: "자세히 보기" });
    deep.onclick = () => {
      const on = root.classList.toggle("deep");
      deep.textContent = on ? "간단히 보기" : "자세히 보기";
      press(deep, on);
      if (!on) tab("all").click();
    };
    press(deep, false);
    document.querySelector("header").append(deep);

    // 추천을 정할 값이 오면 추천부터 보여 준다
    let isSet = false;
    watch($("pick"), { attributes: true, childList: true, subtree: true }, () => {
      if (isSet || !$("fits").children.length || $("tabs").hidden) return;
      isSet = true;
      tab("all").click();
      root.classList.add("answered");
    });

    // 힘의 단위(kPa)가 든 말은 감싸 두고, 자세히 볼 때만 보인다
    const units = /(\. 가장 센 순간도 [^()]*\([^()]*kPa\)|\s?\([^()]*kPa[^()]*\))/;
    const wrap = () => {
      for (const line of document.querySelectorAll(".text li, #why .r, #why .h")) for (const node of [...line.childNodes]) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        if (node.data === "종합 추천") node.data = "추천 사이즈";
        const parts = node.data.split(units);
        if (parts.length > 1) node.replaceWith(...parts.map((part, at) => at % 2 ? make("span", { className: "unit", textContent: part }) : part));
      }
    };
    watch(document.body, { childList: true, subtree: true }, wrap);
  }

  document.addEventListener("DOMContentLoaded", () => (root.classList.contains("compare") ? compare() : webcam()));
})();
