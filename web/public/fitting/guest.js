/* 상품 화면(/products/...)과 옷장(/closet)에 끼워 넣었을 때만 쓰는 손님용 차림. 처음에는 아바타, 이 사이즈가 맞는지, 자주 쓰는 동작만 보이고 나머지는 접어 둔다.
   기능은 하나도 지우지 않는다. 원래 단추를 그대로 두고 대신 눌러 준다. 이 파일을 주소로 바로 열면 아무 일도 하지 않는다. */
(() => {
  const root = document.documentElement;
  try { if (top === self || !/^\/(products\/|closet$)/.test(top.location.pathname)) return; } catch { return; }
  // 손님에게는 밝은 배경을 보여 준다. 비교 화면 안의 아바타 창도 같다
  root.classList.add("bright");
  // 비교 화면 안의 아바타 창
  if (root.classList.contains("em")) {
    // 단면: 비교 화면이 그림을 가져가서 아바타의 오른쪽 아래에 겹친다
    document.addEventListener("DOMContentLoaded", () => {
      document.getElementById("spaceBox").classList.add("own");
      document.getElementById("spaceMap").classList.add("small");
    });
    // 옷장에서 착용감이나 여유를 켜면 둘레 여유(cm)를 몸 옆에 적는다
    addEventListener("message", ({ origin, source, data }) => {
      if (origin === location.origin && source === parent && typeof data?.detail === "boolean") root.classList.toggle("detail", data.detail);
    });
    return;
  }
  root.classList.add("guest");

  const $ = (id) => document.getElementById(id);
  const make = (tag, props = {}, ...children) => { const made = Object.assign(document.createElement(tag), props); made.append(...children); return made; };
  const watch = (target, options, run) => { new MutationObserver(run).observe(target, options); run(); };
  const press = (button, on) => { if (button.getAttribute("aria-pressed") !== String(on)) button.setAttribute("aria-pressed", on); };

  // 짧은 이름 앞에 그림을 붙이고, 온전한 이름은 화면을 읽어 주는 기능과 마우스를 올렸을 때 나오게 둔다
  const icons = { camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6", follow: "M7 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4M7 11v5l-2 4M7 16l2 4M4 13l3-2 3 2M17 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4M17 11v5l-2 4M17 16l2 4M14 13l3-2 3 2" };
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

  /** 앞말의 받침에 맞춰 조사를 붙인다. 사이즈는 읽는 소리로 본다: L(엘), M(엠), 78(칠십팔)은 받침이 있고 S(에스), XS, 82(팔십이)는 없다 */
  const josa = (word, a, b) => word + ((/[A-Za-z\d]$/.test(word) ? /[LMNR013678]$/i.test(word) : (word.charCodeAt(word.length - 1) - 44032) % 28) ? a : b);
  /** 켜고 끄는 단추. 처음에는 숨겨 두고, 색이 준비된 옷에서만 보여 준다 */
  const toggle = (run, id, name, on = false) => {
    const button = make("button", { type: "button", id, textContent: name, hidden: true, onclick: () => { press(button, button.getAttribute("aria-pressed") !== "true"); run(button.getAttribute("aria-pressed") === "true"); } });
    press(button, on);
    return button;
  };

  /** 색마다 무슨 뜻인지. 색은 look.css의 --press, --stretch, --pull이고 feel.js의 HUE와 같다 */
  const hueText = '<i style="background:var(--press)"></i>조임 <i style="background:var(--stretch)"></i>늘어남 <i style="background:var(--pull)"></i>당김 <i class="dot"></i>닿음';

  // ---------- 웹캠 화면 ----------
  function webcam() {
    const isCamera = () => document.body.classList.contains("mirror");

    // 위: 지금 켠 기능의 이름과, 다른 웹캠 기능으로 바꾸는 단추. 이름은 상품 화면과 옷장의 단추와 같다.
    // 아바타 혼자 움직이는 모습은 비교 화면에서 보므로 여기에는 단추를 두지 않는다
    label($("follow"), "follow", "웹캠으로 아바타 움직여 보기", "아바타가 카메라에 비친 내 동작 따라 하기");
    label($("start"), "camera", "웹캠으로 직접 입어 보기", "카메라에 비친 내 몸에 입어 보기");
    $("bar").prepend($("follow"), $("start"));
    // 옷과 카메라를 불러오는 동안에도 누른 기능의 이름을 먼저 보여 준다. 켜졌거나 못 켰으면 지운다
    const asked = new URLSearchParams(location.search), wanted = asked.has("wear") ? "start" : asked.has("follow") ? "follow" : "";
    if (wanted) {
      root.classList.add("waiting");
      $(wanted).classList.add("wanted");
      document.body.append(make("div", { id: "wait" }, make("b", { textContent: "카메라를 켜는 중이에요" }), make("span", { textContent: "처음에는 옷을 불러오느라 조금 걸려요" })));
      const done = () => {
        if (!isCamera() && !/카메라 권한|시작하지 못했/.test($("say").textContent)) return;
        for (const one of waits) one.disconnect();
        root.classList.remove("waiting");
        $(wanted).classList.remove("wanted");
        $("wait").remove();
      };
      const waits = [new MutationObserver(done), new MutationObserver(done)];
      waits[0].observe(document.body, { attributes: true, attributeFilter: ["class"] });
      waits[1].observe($("say"), { childList: true, characterData: true, subtree: true });
    }

    // 동작, 장소, 조명과 다른 옷 고르기는 옷장이 한다. 여기서는 원래 단추를 숨긴다
    for (const id of ["home", "moveb", "pickb", "panel"]) $(id).classList.add("moved");
    const feel = $("feelBox");
    feel.open = false;

    // 오른쪽 위: 이 사이즈가 맞는지
    const head = make("div", { className: "sizes" }), line = make("p"), body = make("div"), link = make("a", { textContent: "사이즈 비교" });
    const more = make("details", { className: "fold" }, make("summary", { textContent: "자세히" }), body, $("info"), link);
    // 착용감 보기: 접어 둔 "전체" 단추를 대신 누른다. 끄면 하나씩 켠 것까지 모두 끈다
    const kinds = [...$("feels").querySelectorAll("[data-f]"), $("space")], isOn = (button) => button.getAttribute("aria-pressed") === "true";
    const calm = () => root.classList.toggle("calm", !feel.open && !kinds.some(isOn));
    const hues = make("p", { id: "hues" });
    const feeling = toggle((on) => {
      // 색을 칠하기 전에 옅은 차림부터 푼다
      if (on) root.classList.remove("calm");
      if (on !== isOn($("feelAll"))) $("feelAll").click();
      if (!on) for (const button of kinds) if (isOn(button)) button.click();
    }, "feeling", "착용감 보기");
    watch($("feels"), { attributes: true, subtree: true, attributeFilter: ["hidden", "aria-pressed"] }, () => {
      const on = kinds.some(isOn);
      feeling.hidden = $("feels").hidden;
      press(feeling, on);
      hues.innerHTML = on ? hueText + (isOn($("space")) ? " <span>비치는 천은 여유</span>" : "") : "";
      calm();
    });
    feel.addEventListener("toggle", calm);
    // 착용감은 끄고 시작한다. 손님이 "착용감 보기"를 누르면 켠다
    $("spaceMap").classList.add("small");
    const card = make("div", { id: "answer", hidden: true }, head, line, feeling, hues, more);
    // 단면: 몸과 옷 사이에 얼마나 남는지. 접힌 상자에서 꺼내, 비교 화면처럼 아바타를 가리지 않게 오른쪽 아래에 작게 겹친다
    document.body.append(card, $("spaceBox"));
    const answer = () => {
      const row = document.querySelector('#items [aria-label="고른 상의 사이즈"],#items [aria-label="고른 하의 사이즈"]');
      const note = document.querySelector("#items .why");
      const cells = [...$("info").querySelectorAll("tr")].slice(1).map((line) => [...line.children].map((cell) => cell.textContent)).filter(([part]) => part === "가슴" || !root.classList.contains("toponly"));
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
      if (hem && !root.classList.contains("toponly")) lines.push(`바지가 발목보다 ${hem[1]}cm ${hem[2] === "깁" ? "길어요" : "짧아요"}`);
      const advice = [...(note?.querySelectorAll("li") ?? [])].map((line) => line.textContent).filter((line) => /추천 사이즈|입을 수 있는 사이즈|맞는 사이즈|흘러내릴/.test(line)).sort((a, b) => Number(/사이즈/.test(b)) - Number(/사이즈/.test(a)));
      const height = $("items").querySelector("strong")?.textContent.match(/\d{3}/)?.[0];
      const best = isBest ? size : advice.join(" ").match(/추천 사이즈는 (.+?)(?:예요|이에요)/)?.[1];
      card.classList.toggle("best", isBest);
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

    // 카메라를 켜면 내 모습을 가리지 않게 접는다
    let wasCamera = false;
    watch(document.body, { attributes: true, attributeFilter: ["class"] }, () => {
      if (isCamera() !== wasCamera) { wasCamera = isCamera(); if (wasCamera) more.open = false; }
    });
  }

  // ---------- 비교 화면 ----------
  function compare() {
    const tab = (name) => document.querySelector(`#tabs [data-m=${name}]`);
    tab("all").textContent = "종합 추천";
    tab("size").textContent = "치수별 비교 및 추천";
    tab("feel").textContent = "착용감별 비교 및 추천";
    $("tabs").prepend(tab("all"));
    label(document.querySelector("#go [data-go=wear]"), "camera", "웹캠으로 직접 입어 보기", "카메라에 비친 내 몸에 입어 보기");
    label(document.querySelector("#go [data-go=follow]"), "camera", "웹캠으로 아바타 움직여 보기", "아바타가 카메라에 비친 내 동작 따라 하기");

    // 이 창은 내용만큼 길어서 손님 화면의 높이를 모른다. 아바타가 첫 화면에 들어오게 look.css에 알려 준다
    const setScreen = () => root.style.setProperty("--screen", `${top.innerHeight}px`);
    top.addEventListener("resize", setScreen);
    addEventListener("pagehide", () => top.removeEventListener("resize", setScreen));
    setScreen();

    // 동작은 아바타 아래에 그림으로 두고, 장소와 조명은 접어 둔다. 사이트가 이 손님과 옷에 고른 동작부터 보여 주고, 그 동작과 장소에 추천을 붙인다
    const acts = $("acts"), asked = new URLSearchParams(location.search), place = asked.get("place") ?? "", board = document.querySelector("main");
    const groups = { 일상: ["", "walk", "sit", "stairs", "squat", "jump", "spin"], 운동: ["golf", "tennis", "hike", "climb", "swim", "run"], 상황: ["talk", "guest"] };
    const places = { fit: "피팅룸", "": "배경 없음", office: "사무실", cafe: "저녁 카페", out: "맑은 야외", golf: "골프장", tennis: "테니스장", gym: "헬스장", pool: "수영장", mountain: "산길", climb: "암벽등반", wedding: "결혼식장", interview: "면접장", runway: "런웨이" };
    // 사이트가 어울리는 동작을 못 찾았으면(default) 걷기로 시작하기만 하고 추천은 붙이지 않는다
    const badge = () => asked.has("default") ? "" : make("em", { textContent: "추천" });
    const row = (name, ...inside) => make("div", { className: "group" }, make("i", { textContent: name }), ...inside);
    let room = "fit", isGlowing = false;
    const setScene = (frames = [...document.querySelectorAll("main iframe")].map((frame) => frame.contentWindow)) => { for (const frame of frames) frame?.postMessage({ room, glow: isGlowing }, location.origin); };
    const chips = Object.entries(places).map(([key, name]) => {
      const chip = make("button", { type: "button", onclick: () => { room = key; root.classList.toggle("roomed", !!key); for (const one of chips) press(one, one === chip); setScene(); } }, name, ...(key && key === place ? [badge()] : []));
      press(chip, key === room);
      return chip;
    });
    const lights = [["기본 조명", false], ["빛에 비추기", true]].map(([name, on]) => {
      const light = make("button", { type: "button", textContent: name, onclick: () => { isGlowing = on; for (const one of lights) press(one, one === light); setScene(); } });
      press(light, !on);
      return light;
    });
    const setActs = () => {
      if (!acts.children.length || acts.dataset.sorted) return;
      acts.dataset.sorted = "true";
      const own = (name) => acts.querySelector(`[data-a="${name}"]`);
      const pick = asked.get("do");
      if (pick) own(pick)?.append(badge());
      // 동작은 탭 셋으로 나누고 그림으로 고른다. 추천한 동작이 든 탭을 펴고 시작한다. 그림은 시험용 바지를 입힌 마네킹이라 상품과 다르다.
      // fit_compare.html이 단추의 첫 글자를 동작 이름으로 읽어서, 그림은 이름 뒤에 넣고 보이는 순서만 바꾼다(look.css)
      const names = Object.keys(groups), first = Math.max(0, names.findIndex((name) => groups[name].includes(pick ?? "")));
      for (const one of acts.querySelectorAll("[data-a]")) one.append(make("img", { src: `./poses/${one.dataset.a || "all"}.webp`, alt: "", width: 84, height: 96 }));
      const strips = names.map((name, at) => make("div", { className: "strip", hidden: at !== first }, ...groups[name].map(own).filter(Boolean)));
      const heads = names.map((name, at) => {
        const head = make("button", { type: "button", textContent: name, onclick: () => { strips.forEach((one, i) => { one.hidden = i !== at; press(heads[i], i === at); }); } });
        press(head, at === first);
        return head;
      });
      acts.replaceChildren(
        make("div", { id: "moves" }, make("div", { className: "heads" }, ...heads), ...strips),
        make("details", { id: "scene", className: "fold" }, make("summary", { textContent: `장소 ${chips.length}곳·조명` }), row("장소", ...chips), row("조명", ...lights)));
    };
    root.classList.add("roomed");
    board.after(acts);
    watch(acts, { childList: true }, setActs);

    // 착용감의 색과 여유 공간은 원래 단추(#kinds)를 대신 눌러 켜고 끈다. 네 가지 색은 켰을 때만 하나씩 고를 수 있다
    const kinds = $("kinds"), hues = [...kinds.querySelectorAll("[data-k]:not([data-k=space])")], space = kinds.querySelector("[data-k=space]"), isOn = (button) => button.getAttribute("aria-pressed") === "true";
    const setKinds = (buttons, on) => { for (const button of buttons) if (isOn(button) !== on) button.click(); };
    const feeling = toggle((on) => setKinds(hues, on), "feeling", "착용감 색 보기"), roomy = toggle((on) => setKinds([space], on), "roomy", "여유 공간 보기");
    acts.after(make("div", { id: "switches" }, feeling, roomy, kinds));
    watch(kinds, { attributes: true, subtree: true, attributeFilter: ["hidden", "aria-pressed"] }, () => {
      const isColored = hues.some(isOn);
      feeling.hidden = roomy.hidden = kinds.hidden;
      press(feeling, isColored);
      press(roomy, isOn(space));
    });
    // 여유 공간을 켜면 옷이 비쳐서, 끄고 시작한다. 손님이 켜면 탭을 바꿔도 그대로 둔다. 색은 치수별에서만 끄고 시작하고, 색 단추는 늘 보인다
    press(space, false); // fit_compare.html도 손님 화면에서는 꺼 두고 시작한다
    watch($("tabs"), { attributes: true, subtree: true, attributeFilter: ["aria-selected"] }, () => {
      const now = $("tabs").querySelector("[aria-selected=true]")?.dataset.m ?? "all";
      if (root.dataset.tab === now) return;
      root.dataset.tab = now;
      setKinds(hues, now !== "size");
    });

    addEventListener("message", ({ origin, source, data }) => {
      if (origin !== location.origin || !data?.ready) return;
      setTimeout(() => setScene([source]));
    });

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
        const parts = node.data.split(units);
        if (parts.length > 1) node.replaceWith(...parts.map((part, at) => at % 2 ? make("span", { className: "unit", textContent: part }) : part));
      }
    };
    // 종합 추천과 한 줄 이유, 사이즈끼리 견준 표, 담기. 숫자가 든 이유는 원래 글(#why)이 말하고, 눌러야 나온다
    const reason = make("p", { id: "reason" }), chart = make("table", { id: "chart" });
    const because = make("button", { type: "button", id: "because", textContent: "추천 이유", onclick: () => { because.setAttribute("aria-expanded", root.classList.toggle("because")); } });
    // 추천 이유와 수선 추천은 펼친 채로 시작하고, 손님이 접을 수 있다
    root.classList.add("because");
    because.setAttribute("aria-expanded", true);
    // 담기는 바깥의 상품 화면이 한다(fitting-page.tsx). 여기서는 추천한 사이즈를 알리고, 받은 글을 단추에 적는다
    const buy = make("button", { type: "button", id: "buy", hidden: true, onclick: () => parent.postMessage({ buy: true }, location.origin) });
    // 담기와 저장, 손님의 치수는 사이트에서 연 옷(opened)에만 쓴다. 상의와 하의를 바꿔 다른 옷을 보는 동안에는 앞 옷이 담기지 않게 단추를 숨긴다. 지금 보는 옷은 주소의 product다
    let told, opened, buyText;
    const shown = () => new URLSearchParams(location.search).get("product"), isOpened = () => opened === shown();
    const tellPick = (size) => { if (told !== size) parent.postMessage({ pick: told = size }, location.origin); };
    addEventListener("message", ({ origin, source, data }) => {
      if (origin !== location.origin || source !== parent || !data?.buy) return;
      opened = data.buy.garment;
      buyText = data.buy.text;
      buy.hidden = !buyText || !isOpened();
      buy.disabled = data.buy.isOff;
      buy.textContent = data.buy.text ?? "";
    });
    // 추천 사이즈는 바깥의 상품 화면이 손님의 치수로 고른 것을 따른다(fitting-page.tsx). 이 화면의 3D와 숫자는 아바타의 몸으로 잰 것이라 누구 기준인지 적는다.
    // 로그인하지 않았거나 치수를 모르는 옷이면 오지 않고, 그때는 아바타에게 맞는 사이즈를 그대로 쓴다. size가 null이면 손님에게 맞는 사이즈가 없다
    let mine = null;
    const setMine = () => { mine = window.mine?.garment === shown() ? window.mine : null; };
    const basis = make("p", { id: "basis", hidden: true });
    const isTrimmed = () => $("trim").getAttribute("aria-pressed") === "true" && root.dataset.tab === "all";
    // 수선 후 보기에서는 고친 치수로 다시 고른 사이즈를 권한다. 치수를 모르는 손님에게는 아바타에게 맞는 사이즈가 없을 때만, 줄이면 입을 수 있는 사이즈를 권한다
    const before = () => mine ? mine.size : $("why").dataset.bySize || null;
    const mended = () => { const { bySize, mend, mendSize } = $("why").dataset; return mine ? mine.after ?? null : !bySize && mend && !isOut(mend) ? mendSize : null; };
    const bestSize = () => (isTrimmed() && mended()) || before();
    addEventListener("message", ({ origin, source, data }) => {
      if (origin !== location.origin || source !== parent || !data?.mine) return;
      window.mine = data.mine;
      setMine();
      dispatchEvent(new Event("mine"));
      explain(); shorten(); compareSizes();
    });
    // 수선: 고치면 몸에 맞는 옷이면 처음부터 알려 주고, 고친 모습을 켜 보고 옷장에 넣을 수 있다
    const mendText = make("span"), after = make("button", { type: "button", id: "after", textContent: "수선한 모습 보기", onclick: () => $("trim").click() });
    // 저장 단추는 하나만 둔다. 수선한 모습에서는 고칠 수 있는 사이즈가 나오고, 고른 사이즈를 저장한다. 고르지 않으면 추천한 사이즈다
    const plain = (mend) => mend.replace(/ → [\d.]+cm/g, ""), keepSizes = make("div", { id: "keepSizes", hidden: true });
    keepSizes.setAttribute("role", "group");
    keepSizes.setAttribute("aria-label", "수선할 사이즈");
    let picked = "";
    /** 고치거나 저장할 사이즈와 고칠 곳. 추천한 사이즈는 fit_compare.html이 #why에, 나머지는 카드에 적는다 */
    const mendables = () => {
      const { mendSize, mend } = $("why").dataset, cards = [...document.querySelectorAll("main:not(.off) section")].map((card) => card.dataset);
      return cards.filter((card) => card.mend || card.size === mendSize).map((card) => ({ size: card.size, mend: card.size === mendSize ? mend : card.mend, left: card.left }));
    };
    const pickedMend = () => (isTrimmed() && picked !== $("why").dataset.mendSize && mendables().find(({ size }) => size === picked)) || null;
    // 저장했는지는 옷, 사이즈, 고칠 곳마다 기억해서, 다른 사이즈를 보고 와도 두 번 저장하지 않게 한다
    const keepStates = new Map(), keepKey = (size, mend) => [$("name").textContent, size, plain(mend)].join("|");
    const SAVING = "저장하는 중", KEPT = "옷장에 저장했어요", sent = new Map();
    const keep = make("button", { type: "button", id: "keep", onclick: () => {
      const { size, mend } = pickedMend() ?? { size: $("why").dataset.mendSize, mend: $("why").dataset.mend };
      sent.set(size, keepKey(size, mend));
      keepStates.set(sent.get(size), SAVING);
      setKeep();
      parent.postMessage({ keep: { size, mend: plain(mend) } }, location.origin);
    } });
    const setKeep = () => {
      const { size, mend } = pickedMend() ?? { size: $("why").dataset.mendSize, mend: $("why").dataset.mend };
      keep.hidden = !mend || !isOpened();
      if (keep.hidden) return;
      const state = keepStates.get(keepKey(size, mend)), text = state ?? `${size} 수선 후 옷장에 저장`;
      if (keep.textContent !== text) keep.textContent = text;
      keep.disabled = state === SAVING || state === KEPT;
    };
    const setKeepSizes = () => {
      const list = isTrimmed() ? mendables() : [], now = pickedMend()?.size ?? $("why").dataset.mendSize, said = [now, ...list.map(({ size }) => size)].join("|");
      keepSizes.hidden = list.length < 2;
      if (keepSizes.dataset.said === said) return;
      keepSizes.dataset.said = said;
      keepSizes.replaceChildren(...list.map(({ size }) => {
        const one = make("button", { type: "button", textContent: size, onclick: () => { picked = size; explain(); } });
        press(one, size === now);
        return one;
      }));
    };
    // 저장됐다는 답을 사이트에서 받은 다음에 저장했다고 적는다
    addEventListener("message", ({ origin, source, data }) => {
      if (origin !== location.origin || source !== parent || !sent.has(data?.kept?.size)) return;
      keepStates.set(sent.get(data.kept.size), data.kept.isKept ? KEPT : "저장하지 못했어요. 다시 누르기");
      setKeep();
    });
    /** 옷을 늘려야 하는 수선은 시접이 남아 있어야 할 수 있어서 맞는다고 하지 않는다 */
    const isOut = (mend = "") => mend.includes("늘림"), ask = "수선집 확인 필요";
    /** "허리 줄임 6cm, 바지 기장 줄임 5cm"를 문장으로 바꾼다. 예: "M 사이즈는 허리를 6cm, 바지 기장을 5cm 줄이면 잘 맞아요". left는 밑단을 줄일 수 있는 만큼(6cm) 줄여도 남는 길이다 */
    const mendLine = (size, mend = "", left = "") => {
      const parts = [...plain(mend).matchAll(/([^,]+?) (늘림|줄임) ([\d.]+)cm/g)].map(([, part, way, cm]) => [way, `${josa(part.trim(), "을", "를")} ${cm}cm`]);
      const say = (way) => parts.filter(([own]) => own === way).map(([, text]) => text).join(", "), out = say("늘림"), less = say("줄임");
      return `${size} 사이즈는 ${[out && `${out} ${less ? "늘리고" : "늘리면"}`, less && `${less} ${left ? "줄여도" : "줄이면"}`].filter(Boolean).join(", ")} ${left ? `${left}cm 길어요` : "잘 맞아요"}${out ? ". 늘릴 수 있는지는 수선집에 물어보세요" : ""}`;
    };
    const mending = make("details", { id: "mending", className: "fold", hidden: true, open: true }, make("summary", { textContent: "수선 추천" }), keepSizes, mendText, make("div", {}, after, keep));
    watch($("trim"), { attributes: true, attributeFilter: ["aria-pressed"] }, () => { press(after, $("trim").getAttribute("aria-pressed") === "true"); picked = ""; });
    $("name").after(reason);
    $("tabs").after(basis, chart, because, $("pick"), mending, buy, $("go"));
    /** 수선하지 않았을 때의 추천과 그때의 옷, 사이즈. 수선한 모습을 보다가 다른 탭으로 가면 수선이 꺼지므로 이 글로 되돌린다 */
    let unmended = null;
    const nowFor = () => `${shown()}|${before()}`;
    const tell = (title, text) => {
      if (!isTrimmed()) unmended = { title, text, for: nowFor() };
      const said = title + text;
      if (reason.dataset.said === said) return;
      reason.dataset.said = said;
      reason.replaceChildren(make("strong", { textContent: title }), ...(text ? [make("span", { textContent: text })] : []));
    };
    const setBasis = () => {
      // 바꿔서 보는 다른 옷은 손님의 치수로 고르지 않으므로, 추천도 아바타 기준이라고 적는다
      basis.hidden = !window.mine;
      if (basis.hidden) return;
      const text = !mine ? `추천과 치수는 ${window.mine.basis} 아바타 기준이에요` : isTrimmed() ? `수선 길이는 ${mine.isGuessed ? "짐작한 " : ""}내 치수, 3D는 ${mine.basis} 아바타 기준이에요` : `3D와 치수는 ${mine.basis} 아바타 기준이에요`;
      if (basis.textContent !== text) basis.textContent = text;
    };
    const tellNone = (title, text) => tell(title.replace("추천하지 않는 옷", "마음에 드는 핏으로 고르세요"), text.split(". ")[0]);
    /** 추천한 사이즈와 한 줄 이유 */
    const tellSize = (size) => {
      const { byFeel, slip, only, has3d } = $("why").dataset;
      if (has3d === "no") return tell(`종합 추천 사이즈는 ${size}`, `내 치수에 가장 잘 맞아요. ${size} 사이즈는 아직 3D로 입혀 볼 수 없어요`);
      tell(`종합 추천 사이즈는 ${size}`, (!mine && only) || (!byFeel ? (mine ? "내 치수에 가장 잘 맞아요" : "") : byFeel === size ? "치수와 착용감이 모두 잘 맞아요"
        : slip ? `${byFeel} 사이즈는 덜 조이지만 ${slip}cm 더 흘러내려요` : `편한 옷이 좋으면 ${byFeel} 사이즈도 괜찮아요`));
    };
    const explain = () => {
      setMine();
      setBasis();
      buy.hidden = !buyText || !isOpened();
      const why = $("why"), heads = [...why.querySelectorAll(".h")];
      if (!why.classList.contains("all") || !heads.length) {
        if (!unmended || isTrimmed()) return;
        // 다른 탭에서 상의와 하의를 바꾸거나 손님의 치수가 늦게 오면, 적어 둔 추천은 지금 옷의 것이 아니다
        if (unmended.for === nowFor()) return tell(unmended.title, unmended.text);
        if (before()) return tellSize(before());
        return why.dataset.none ? tellNone(why.dataset.none, why.dataset.noneWhy) : tell("맞는 사이즈가 없어요", "내 치수로 확인했어요");
      }
      const other = pickedMend(), { mendSize, mend, left } = other ? { ...other, mendSize: other.size } : why.dataset;
      const mendSaid = mend ? mendLine(mendSize, mend, left) : `${mendSize} 사이즈는 고칠 곳이 없어요`;
      if (mendText.textContent !== mendSaid) mendText.textContent = mendSaid;
      setKeepSizes();
      setKeep();
      // 3D가 없는 사이즈는 품과 허리를 잰 적이 없다. 줄일 기장도 모르면 "고칠 곳이 없어요"라고 하지 않는다
      const has3d = why.dataset.has3d !== "no";
      mendText.hidden = !has3d && !mend;
      const bySize = why.querySelector(".r")?.textContent ?? "";
      const sizes = heads.flatMap((head) => [...head.querySelectorAll("strong")].map((size) => size.textContent));
      const isMine = !!mine && mine.size !== (sizes[0] ?? null);
      const after = isTrimmed() && mended(), waistCm = (why.dataset.mend ?? "").match(/허리 줄임 ([\d.]+)cm/)?.[1];
      if (after && after !== before()) return tell(`수선하면 종합 추천은 ${after}`, `${waistCm ? `허리를 ${waistCm}cm 줄이면 ${after} 사이즈가 가장 잘 맞아요. ` : ""}수선은 따로 맡겨야 해요`);
      if (isMine && !mine.size) return tell("맞는 사이즈가 없어요", "내 치수로 확인했어요");
      if (!isMine && !sizes.length) return tellNone(heads[0].textContent, bySize);
      tellSize(isMine ? mine.size : sizes[0]);
    };
    /** 카드의 글에서 표에 넣을 값만 뽑는다. 부위마다 남는 cm, 움직일 때 가장 조이는 곳, 흘러내리는 정도 */
    const factsOf = (lines) => {
      const all = lines.join("\n"), where = all.match(/^(?:(.+) 때|(계단)에서) (\S+)[을를] (가장 세게|\S+보다 덜)? ?조여요/m), slip = all.match(/([\d.]+)cm 더 흘러내려요/)?.[1];
      const facts = lines.flatMap((line) => {
        if (/^\S+: .+로 고쳐 몸과 같아요$/.test(line)) return [[`${line.split(":")[0]}둘레 여유`, "수선 후 0cm"]];
        const found = line.match(/^(\S+): 몸보다 ([\d.]+)cm (커요|작아요)$/);
        return found ? [[`${found[1]}둘레 여유`, Number(found[2]) < 0.5 ? "딱 맞음" : `${Math.round(found[2])}cm${found[3] === "커요" ? "" : " 작음"}`]] : [];
      });
      const tightest = /^가장 덜 조여요/m.test(all) ? "가장 덜 조임" : /거의 없어요/.test(all) ? "거의 없음" : where ? where[4]?.endsWith("보다 덜") ? "중간" : `${where[1] ? `${where[1]} 때` : "계단에서"} ${where[3]} 조임` : null;
      const force = all.match(/([\d.]+ kPa)\)/)?.[1], mend = lines.find((line) => line.startsWith("수선: "))?.slice(4);
      if (tightest) facts.push(["조임", [tightest, force].filter(Boolean).join(" ")]);
      if (slip) facts.push(["흘러내림", `+${slip}cm`]);
      else if (/가장 덜 흘러내려요/.test(all)) facts.push(["흘러내림", "가장 적음"]);
      facts.push(["수선", mend ? plain(mend).replace(/바지 기장/g, "기장").replace(/(늘림|줄임) ([\d.]+cm)/g, "$2 $1") : "없음"]);
      return new Map(facts);
    };
    const compareSizes = () => {
      const best = bestSize();
      tellPick(best);
      if (root.dataset.tab !== "all") return;
      const columns = [...document.querySelectorAll("main:not(.off) section")].filter((card) => card.dataset.size).map((card) => {
        const facts = factsOf([...card.querySelectorAll(".text li")].map((item) => item.textContent));
        return { name: card.dataset.size, facts: card.dataset.fit ? new Map([["핏", card.dataset.fit], ...facts]) : facts };
      });
      const names = [...new Set(columns.flatMap(({ facts }) => [...facts.keys()]))], cell = (tag, { name }, text) => make(tag, { className: name === best ? "best" : "", textContent: text });
      const rows = names.map((name) => [name, ...columns.map(({ facts }) => facts.get(name) ?? "모름")]), said = JSON.stringify([best, columns.map(({ name }) => name), rows]);
      if (chart.dataset.said === said) return;
      chart.dataset.said = said;
      chart.replaceChildren(make("tr", {}, make("td"), ...columns.map((column) => cell("th", column, column.name))), ...rows.map(([name, ...values]) => make("tr", { className: name === "핏" ? "fit" : "" }, make("th", { textContent: name }), ...values.map((value, at) => cell("td", columns[at], value)))));
    };
    // 사이즈마다 위에 이름과 핏을 적는다. 예: "M 추천", "치수 넉넉한 핏 · 착용감 가장 조임". 아바타의 오른쪽 아래에는 단면을 겹친다
    const shorten = () => {
      const mode = root.dataset.tab;
      for (const card of document.querySelectorAll("main:not(.off) section")) {
        const view = card.querySelector(".view");
        if (!view || !card.dataset.size) continue;
        if (!view.querySelector(".cut")) view.append(make("div", { className: "cut", hidden: true }, make("small", { textContent: "천과 몸 사이" }), make("canvas")));
        const { size, fit, feelFit, feel, mend } = card.dataset, isMended = $("trim").getAttribute("aria-pressed") === "true" && mode === "all" && !!mend;
        const words = mode === "size" ? fit : [mode === "feel" ? feelFit : fit, !isMended && feel].filter(Boolean).join(" · ");
        const own = mode === "size" ? bestSize() : mode === "feel" ? $("why").dataset.byFeel || bestSize() : "", isBest = mode === "all" && (mine || isTrimmed()) ? bestSize() === size : card.classList.contains("best"), isOwn = !!own && own === size && !$("fits").querySelector("[aria-pressed=true]");
        // 고치면 맞는 사이즈에는 모두 "수선하면 추천"을 붙인다. 밑단을 줄여도 긴 사이즈에는 붙이지 않는다. 테두리는 그중 종합 추천인 사이즈에만 둔다
        const badge = isMended ? (isOut(mend) ? ask : isBest && size === before() ? "종합 추천" : isBest && mine ? "수선하면 종합 추천" : card.dataset.left ? "" : "수선하면 추천") : isBest ? "종합 추천" : mode === "all" && size === $("why").dataset.also && $("why").dataset.bySize === bestSize() ? "편한 옷 추천" : isOwn ? (mode === "size" ? "치수 추천" : $("why").dataset.byFeel ? "착용감 추천" : "종합 추천") : "", said = [size, words, badge].join("|");
        card.classList.toggle("own", isOwn || badge === "편한 옷 추천" || mode === "all" && isBest);
        let cap = card.querySelector(".cap");
        if (!cap) card.prepend(cap = make("div", { className: "cap" }));
        if (cap.dataset.said === said) continue;
        cap.dataset.said = said;
        cap.replaceChildren(make("strong", { textContent: size }), ...(badge ? [make("em", { textContent: badge })] : []), ...(words ? [make("span", {}, ...words.split(" · ").map((word, i) => i ? ` · ${word}` : make("b", { textContent: word })))] : []));
      }
      // 추천한 사이즈는 고칠 곳이 없어도, 다른 사이즈를 고쳐 볼 수 있으면 보여 준다
      mending.hidden = mode !== "all" || ![...document.querySelectorAll("main:not(.off) section")].some((card) => card.dataset.mend);
    };
    watch(document.body, { childList: true, subtree: true }, () => { explain(); wrap(); shorten(); compareSizes(); });
    // 움직이는 동안의 단면을 아바타 창에서 가져와 그림의 오른쪽 아래에 겹쳐 그린다
    setInterval(() => {
      for (const card of document.querySelectorAll("main:not(.off) section")) {
        const cut = card.querySelector(".cut"), map = card.querySelector("iframe.on")?.contentDocument?.getElementById("spaceMap");
        if (!cut) continue;
        const isDrawn = $("trim").getAttribute("aria-pressed") !== "true" && !!map && map.width % 180 === 0 && map.height === 168;
        if (cut.hidden === isDrawn) cut.hidden = !isDrawn;
        if (!isDrawn) continue;
        const canvas = cut.lastChild, pen = canvas.getContext("2d");
        if (canvas.width !== map.width) { canvas.width = map.width; canvas.height = map.height; cut.style.width = `${map.width / 2.4}px`; }
        pen.clearRect(0, 0, canvas.width, canvas.height);
        pen.drawImage(map, 0, 0);
      }
    }, 100);
  }

  document.addEventListener("DOMContentLoaded", () => (root.classList.contains("compare") ? compare() : webcam()));
})();
