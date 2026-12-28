/* 상품 화면(/products/...)에 끼워 넣었을 때만 쓰는 손님용 차림. 처음에는 아바타, 이 사이즈가 맞는지, 자주 쓰는 동작만 보이고 나머지는 접어 둔다.
   기능은 하나도 지우지 않는다. 원래 단추를 그대로 두고 대신 눌러 준다. 이 파일을 주소로 바로 열면 아무 일도 하지 않는다. */
(() => {
  const root = document.documentElement;
  try { if (top === self || !top.location.pathname.startsWith("/products/")) return; } catch { return; }
  // 손님에게는 밝은 배경을 보여 준다. 비교 화면 안의 아바타 창도 같다
  root.classList.add("bright");
  // 비교 화면 안의 아바타 창: 옆에 붙는 cm 표시는 아래 칸의 글과 같은 말이라 "자세히"에서만 보인다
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

  // 짧은 이름 앞에 그림을 붙이고, 온전한 이름은 화면을 읽어 주는 기능과 마우스를 올렸을 때 나오게 둔다
  const icons = { avatar: "M12 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M5 11h14M12 11v5M12 16l-3 5M12 16l3 5", camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6", follow: "M7 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4M7 11v5l-2 4M7 16l2 4M4 13l3-2 3 2M17 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4M17 11v5l-2 4M17 16l2 4M14 13l3-2 3 2" };
  const label = (target, icon, short, full) => {
    target.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[icon]}"/></svg>${short}`;
    target.title = full;
    target.setAttribute("aria-label", full);
  };
  /** 부위마다 남거나 모자란 cm를 한 줄로 줄인다. 예: "허리 3cm, 엉덩이 10cm 여유" */
  const brief = (parts) => {
    const say = (list, word) => (list.length ? `${list.map(([part, cm]) => `${part} ${Math.round(Math.abs(cm))}cm`).join(", ")} ${word}` : "");
    const near = parts.filter(([, cm]) => Math.abs(cm) < 0.5).map(([part]) => part);
    return [say(parts.filter(([, cm]) => cm <= -0.5), "작음"), near.length ? `${near.join(", ")} 딱 맞음` : "", say(parts.filter(([, cm]) => cm >= 0.5), "여유")].filter(Boolean).join(", ");
  };

  // ---------- 웹캠 화면 ----------
  function webcam() {
    const isCamera = () => document.body.classList.contains("mirror");
    const close = () => { $("panel").hidden = true; };

    // 위: 보는 방법 세 가지
    const avatar = make("button", { type: "button", onclick: () => { if (isCamera()) $("moveb").click(); else close(); } });
    label(avatar, "avatar", "아바타", "아바타로 보기");
    label($("start"), "camera", "카메라", "카메라로 입어 보기");
    label($("follow"), "follow", "따라 하기", "내 동작 따라 하기");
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
    const head = make("div", { className: "sizes" }), line = make("p"), body = make("div"), link = make("a", { textContent: "사이즈 비교" });
    const more = make("details", { className: "fold" }, make("summary", { textContent: "자세히" }), body, $("info"), link);
    const card = make("div", { id: "answer", hidden: true }, head, line, more);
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
      const best = isBest ? size : advice.join(" ").match(/추천 사이즈는 (.+?)(?:예요|이에요)/)?.[1];
      const named = (tag, name) => make(tag, tag === "button" ? { type: "button" } : {}, name, ...(name === best ? [make("em", { textContent: "추천" })] : []));
      head.replaceChildren(...(sizes.length > 1 ? sizes.map((own) => { const button = named("button", own.textContent); button.onclick = () => own.click(); press(button, own.getAttribute("aria-pressed") === "true"); return button; }) : size && size !== "예시" ? [named("strong", size)] : []));
      const eases = cells.filter(([part]) => part !== "허벅지").map(([part, , , ease]) => [part, Number(ease)]).filter(([, cm]) => Number.isFinite(cm));
      line.textContent = stretches && eases.some(([, cm]) => cm < 0) ? "몸에 붙게 늘려 입는 옷" : brief(eases);
      line.className = !stretches && eases.some(([, cm]) => cm <= -0.5) ? "small" : "";
      const own = note?.querySelector(".cmp");
      link.hidden = !own || sizes.length < 2;
      if (own) link.href = own.href;
      body.replaceChildren(
        make("ul", {}, ...[...new Set([...(fit ? [fit] : []), ...advice, ...lines])].map((line) => make("li", { textContent: line }))),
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
      if (isCamera() !== wasCamera) { wasCamera = isCamera(); if (wasCamera) more.open = false; }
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
    label(document.querySelector("#go [data-go=wear]"), "camera", "카메라", "카메라로 입어 보기");
    label(document.querySelector("#go [data-go=follow]"), "follow", "따라 하기", "내 동작 따라 하기");

    // 동작은 셋만 먼저 보인다
    const first = ["", "walk", "sit"], acts = $("acts");
    const rest = make("button", { type: "button", textContent: "더 보기", id: "restActs", onclick: () => { acts.classList.toggle("all"); rest.textContent = acts.classList.contains("all") ? "접기" : "더 보기"; } });
    const setActs = () => {
      if (!acts.children.length || rest.isConnected) return;
      for (const name of first) { const button = acts.querySelector(`[data-a="${name}"]`); button.classList.add("first"); acts.append(button); }
      for (const button of acts.querySelectorAll("button:not(.first)")) acts.append(button);
      acts.after(rest);
    };
    watch(acts, { childList: true }, setActs);

    // 추천한 까닭, 치수와 착용감 탭, 단위가 붙은 숫자는 "자세히"를 눌러야 나온다
    const deep = make("button", { type: "button", id: "deep", textContent: "자세히" });
    deep.onclick = () => {
      const on = root.classList.toggle("deep");
      deep.textContent = on ? "간단히" : "자세히";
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
    // 카드마다 사이즈와 한 줄만 먼저 보인다. 원래 글은 "자세히"에서 보인다
    const shorten = () => {
      const cards = [...document.querySelectorAll("main:not(.off) section")];
      for (const card of cards) {
        const text = card.querySelector(".text"), title = text?.querySelector("h2");
        if (!title || text.querySelector(".brief")) continue;
        const parts = [...text.querySelectorAll("li")].flatMap((item) => { const found = item.textContent.match(/^(\S+): 몸보다 ([\d.]+)cm (커요|작아요)$/); return found ? [[found[1], Number(found[2]) * (found[3] === "커요" ? 1 : -1)]] : []; });
        const isBest = card.classList.contains("best");
        title.after(make("div", { className: "brief" }, make("strong", { textContent: title.textContent.split(" ")[0] }), ...(isBest ? [make("em", { textContent: "추천" })] : []), make("span", { textContent: brief(parts) })));
      }
      // 하나만 추천할 때는 카드의 표시로 충분하다. 추천이 없거나 둘이면 위의 한 줄로 까닭을 말한다
      root.classList.toggle("oneBest", cards.filter((card) => card.classList.contains("best")).length === 1);
    };
    watch(document.body, { childList: true, subtree: true }, () => { wrap(); shorten(); });
  }

  document.addEventListener("DOMContentLoaded", () => (root.classList.contains("compare") ? compare() : webcam()));
})();
