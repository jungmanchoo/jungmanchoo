/* 상품 화면(/products/...)과 옷장(/closet)에 끼워 넣었을 때만 쓰는 손님용 차림. 처음에는 아바타, 이 사이즈가 맞는지, 자주 쓰는 동작만 보이고 나머지는 접어 둔다.
   기능은 하나도 지우지 않는다. 원래 단추를 그대로 두고 대신 눌러 준다. 이 파일을 주소로 바로 열면 아무 일도 하지 않는다. */
(() => {
  const root = document.documentElement;
  try { if (top === self || !/^\/(products\/|closet$)/.test(top.location.pathname)) return; } catch { return; }
  // 손님에게는 밝은 배경을 보여 준다. 비교 화면 안의 아바타 창도 같다
  root.classList.add("bright");
  // 비교 화면 안의 아바타 창: 옆에 붙는 cm 표시는 아래 칸의 글과 같은 말이라 "착용감·치수 비교"에서만 보인다
  if (root.classList.contains("em")) {
    const outer = parent.document.documentElement, calm = () => {
      const isBrief = outer.classList.contains("guest") && !outer.classList.contains("deep");
      root.classList.toggle("tidy", isBrief);
      root.classList.toggle("calm", isBrief && !outer.classList.contains("feeling"));
    };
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

  /** 앞말의 받침에 맞춰 조사를 붙인다. 사이즈는 읽는 소리로 본다: L(엘), M(엠), 78(칠십팔)은 받침이 있고 S(에스), XS, 82(팔십이)는 없다 */
  const josa = (word, a, b) => word + ((/[A-Za-z\d]$/.test(word) ? /[LMNR013678]$/i.test(word) : (word.charCodeAt(word.length - 1) - 44032) % 28) ? a : b);
  /** 켜고 끄는 단추. 처음에는 숨겨 두고, 색이 준비된 옷에서만 보여 준다 */
  const toggle = (run, id, name, on = false) => {
    const button = make("button", { type: "button", id, textContent: name, hidden: true, onclick: () => { press(button, button.getAttribute("aria-pressed") !== "true"); run(button.getAttribute("aria-pressed") === "true"); } });
    press(button, on);
    return button;
  };

  /** 색마다 무슨 뜻인지. webcam_tryon.html의 HUES와 같은 색이다 */
  const hueText = '<i style="background:#f0281e"></i>조임 <i style="background:#ffc400"></i>늘어남 <i style="background:#3f7dff"></i>당김 <i class="dot"></i>닿음';

  // ---------- 웹캠 화면 ----------
  function webcam() {
    const isCamera = () => document.body.classList.contains("mirror");
    const close = () => { $("panel").hidden = true; };

    // 위: 보는 방법 세 가지
    const avatar = make("button", { type: "button", onclick: () => { if (isCamera()) $("moveb").click(); else close(); } });
    label(avatar, "avatar", "아바타<span class=\"long\">&nbsp;혼자 움직여 보기</span>", "아바타 혼자 움직여 보기");
    label($("start"), "camera", "직접 입어 보기", "카메라로 내 몸에 입어 보기");
    label($("follow"), "follow", "직접 움직여 보기", "카메라로 내 동작 따라 하기");
    $("bar").prepend(avatar, $("follow"), $("start"));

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
    const card = make("div", { id: "answer", hidden: true }, head, line, feeling, hues, more);
    document.body.append(card);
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
    label(document.querySelector("#go [data-go=wear]"), "camera", "웹캠으로 직접 입어 보기", "카메라에 비친 내 몸에 입어 보기");
    label(document.querySelector("#go [data-go=follow]"), "camera", "웹캠으로 아바타 움직여 보기", "아바타가 카메라에 비친 내 동작 따라 하기");

    // 이 창은 내용만큼 길어서 손님 화면의 높이를 모른다. 아바타가 첫 화면에 들어오게 look.css에 알려 준다
    const setScreen = () => root.style.setProperty("--screen", `${top.innerHeight}px`);
    top.addEventListener("resize", setScreen);
    addEventListener("pagehide", () => top.removeEventListener("resize", setScreen));
    setScreen();

    // 동작은 모두 보인다. 자주 쓰는 셋을 앞에 둔다
    const first = ["", "walk", "sit"], acts = $("acts");
    const setActs = () => {
      if (!acts.children.length || acts.dataset.sorted) return;
      acts.dataset.sorted = "true";
      acts.prepend(...first.map((name) => acts.querySelector(`[data-a="${name}"]`)));
    };
    watch(acts, { childList: true }, setActs);

    // 처음에는 추천과 사이즈마다 한 줄만 보인다. 탭, 단위가 붙은 숫자, 추천한 까닭의 긴 글은 "착용감·치수 비교"를 눌러야 나온다
    const deep = make("button", { type: "button", id: "deep", textContent: "착용감·치수 비교" });
    deep.onclick = () => {
      const on = root.classList.toggle("deep");
      deep.textContent = on ? "간단히" : "착용감·치수 비교";
      press(deep, on);
      // 아바타 창이 달라진 모습을 알아챈 다음에 다시 그린다
      setTimeout(() => { tab("all").click(); showFeel(); });
    };
    press(deep, false);
    document.querySelector("header").append(deep);

    // 착용감 보기: 아바타 창에 바로 알린다. 새로 입힌 아바타에도 같은 모습을 알린다
    const isShown = (button) => !root.classList.contains("deep") && button.getAttribute("aria-pressed") === "true";
    const showFeel = (frames = [...document.querySelectorAll("main:not(.off) iframe")].map((frame) => frame.contentWindow)) => {
      if (root.classList.contains("deep")) return;
      root.classList.toggle("feeling", isShown(feel));
      root.classList.toggle("roomy", isShown(roomy));
      hues.hidden = feel.hidden || !isShown(feel);
      // 아바타 창이 달라진 차림을 알아챈 다음에 칠한다
      setTimeout(() => { for (const frame of frames) frame?.postMessage({ kind: isShown(feel) ? "many" : "", kinds: ["press", "stretch", "pull", "touch"], space: isShown(roomy) }, location.origin); });
    };
    // 착용감은 이 화면의 핵심이라 네 가지를 모두 켠 채로 시작한다. 여유 공간은 옷이 비쳐 보여서 끈 채로 시작한다
    const feel = toggle(() => showFeel(), "feeling", "착용감 보기", true), roomy = toggle(() => showFeel(), "roomy", "여유 공간 보기");
    const hues = make("p", { id: "hues", innerHTML: hueText, hidden: true });
    // 왼쪽 한 칸: 위에 동작, 가운데 아바타, 아래에 켜고 끄는 단추. 오른쪽 칸: 추천, 사이즈끼리 견준 표, 다음에 할 일
    const board = document.querySelector("main"), moves = make("div", { id: "moves" }, acts);
    board.before(moves);
    document.body.append(make("div", { id: "switches" }, feel, roomy, hues));
    const chart = make("table", { id: "chart" }), buy = make("button", { type: "button", id: "buy", hidden: true, onclick: () => parent.postMessage({ buy: true }, location.origin) });
    // 담기는 바깥의 상품 화면이 한다(fitting-page.tsx). 여기서는 추천한 사이즈를 알리고, 받은 글을 단추에 적는다
    let told;
    const tellPick = (size) => { if (told !== size) parent.postMessage({ pick: told = size }, location.origin); };
    $("go").before(chart, buy);
    addEventListener("message", ({ origin, source, data }) => {
      if (origin !== location.origin) return;
      if (source === parent && data?.buy) { buy.hidden = !data.buy.text; buy.disabled = data.buy.isOff; buy.textContent = data.buy.text ?? ""; }
      if (!data?.ready) return;
      if (data.more) feel.hidden = roomy.hidden = false;
      setTimeout(() => showFeel([source]));
    });

    // 추천을 정할 값이 오면 추천부터 보여 준다
    let isSet = false;
    watch($("pick"), { attributes: true, childList: true, subtree: true }, () => {
      if (isSet || !$("fits").children.length || $("tabs").hidden) return;
      isSet = true;
      tab("all").click();
      showFeel();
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
    // 추천한 까닭을 한 문장으로 줄인다. 긴 글(#why)의 뜻을 바꾸지 않고 고른 기준만 남긴다
    const reason = make("p", { id: "reason" });
    $("name").after(reason);
    // picks는 [고른 방법, 사이즈, 까닭]. 방법마다 답을 하나씩만 적는다
    const tell = (title, text, picks = []) => {
      const said = JSON.stringify([title, text, picks]);
      if (reason.dataset.said === said) return;
      reason.dataset.said = said;
      reason.replaceChildren(make("strong", { textContent: title }), ...(text ? [make("span", { textContent: text })] : []),
        ...picks.map(([how, size, note]) => make("span", { className: "by" }, make("i", { textContent: how }), make("b", { textContent: size }), note)));
    };
    const explain = () => {
      const why = $("why"), heads = [...why.querySelectorAll(".h")];
      if (!why.classList.contains("all") || !heads.length) return;
      const [bySize = "", byFeel = ""] = [...why.querySelectorAll(".r")].map((row) => row.textContent), other = byFeel.match(/착용감으로 보면 (\S+) .*?([\d.]+)cm 더 흘러내려요/);
      const sizes = heads.flatMap((head) => [...head.querySelectorAll("strong")].map((size) => size.textContent));
      if (!sizes.length) return tell(heads[0].textContent.replace("추천하지 않는 옷", "마음에 드는 핏으로 고르세요"), bySize.split(". ")[0]);
      const [size] = sizes, isAlone = !!why.dataset.only, isSame = byFeel.includes("거의 같아요"), looser = byFeel.match(/착용감으로 보면 (\S+) 가장 덜/)?.[1];
      tell(`종합 추천 ${size}`, isAlone ? why.dataset.only
        : other ? `${josa(looser, "이", "가")} 덜 조이지만, ${other[2]}cm 더 흘러내려서 ${josa(size, "을", "를")} 골랐어요`
        : looser ? `덜 조이는 옷이 좋으면 ${josa(looser, "을", "를")} 고르세요`
        : byFeel.includes("착용감으로 봐도") ? "치수로 봐도 착용감으로 봐도 같은 사이즈예요"
        : "", [["치수 추천", size, isAlone ? "몸에 맞는 사이즈가 하나예요" : "몸에 맞는 사이즈 중 가장 작아요"],
        ...(isAlone || !/착용감으로/.test(byFeel) ? [] : [["착용감 추천", isSame ? size : looser ?? size, isSame ? "조이는 정도가 비슷해서 치수를 따랐어요" : "몸에 맞는 사이즈 중 가장 덜 조여요"]])]);
    };
    /** 카드의 긴 글에서 표에 넣을 값만 뽑는다. 부위마다 남는 cm, 움직일 때 가장 조이는 곳, 흘러내리는 정도 */
    const factsOf = (lines) => {
      const all = lines.join("\n"), where = all.match(/^(?:(.+) 때|(계단)에서) (\S+)[을를] (가장 세게|\S+보다 덜)? ?조여요/m), slip = all.match(/([\d.]+)cm 더 흘러내려요/)?.[1];
      const facts = lines.flatMap((line) => { const found = line.match(/^(\S+): 몸보다 ([\d.]+)cm (커요|작아요)$/); return found ? [[`${found[1]} 여유`, Number(found[2]) < 0.5 ? "딱 맞음" : `${Math.round(found[2])}cm${found[3] === "커요" ? "" : " 작음"}`]] : []; });
      const tightest = /^가장 덜 조여요/m.test(all) ? "가장 적음" : /거의 없어요/.test(all) ? "거의 없음" : where ? where[4]?.endsWith("보다 덜") ? "중간" : `${where[1] ?? where[2]} 때 ${where[3]}` : null;
      if (tightest) facts.push(["조임", tightest]);
      if (slip) facts.push(["흘러내림", `${slip}cm 더`]);
      else if (/가장 덜 흘러내려요/.test(all)) facts.push(["흘러내림", "가장 적음"]);
      return new Map(facts);
    };
    // 아바타 위에는 사이즈 이름만 두고, 값은 오른쪽 표에 모은다. 원래 글과 숫자는 "착용감·치수 비교"에서 보인다
    const shorten = () => {
      const cards = [...document.querySelectorAll("main:not(.off) section")], titles = cards.map((card) => card.querySelector(".text h2"));
      if (!titles.length || !titles.every(Boolean) || cards.every((card) => card.querySelector(".brief"))) return;
      const columns = cards.map((card, at) => {
        const name = titles[at].textContent.split(" ")[0], best = card.classList.contains("best");
        card.querySelector(".brief")?.remove();
        titles[at].after(make("div", { className: "brief" }, make("b", { textContent: best ? `${name} 추천` : name })));
        return { name, best, facts: factsOf([...card.querySelectorAll(".text li")].map((item) => item.textContent)) };
      });
      // 자세히 볼 때는 탭마다 추천 표시가 달라져서, 표와 담을 사이즈는 처음에 정한 것을 그대로 둔다
      if (root.classList.contains("deep")) return;
      const rows = [...new Set(columns.flatMap(({ facts }) => [...facts.keys()]))];
      const cell = (tag, { best }, text) => make(tag, { className: best ? "best" : "", textContent: text });
      chart.replaceChildren(make("tr", {}, make("td"), ...columns.map((column) => cell("th", column, column.name))), ...rows.map((row) => make("tr", {}, make("th", { textContent: row }), ...columns.map((column) => cell("td", column, column.facts.get(row) ?? "모름")))));
      const pick = columns.filter(({ best }) => best);
      tellPick(pick.length === 1 ? pick[0].name : null);
    };
    watch(document.body, { childList: true, subtree: true }, () => { explain(); wrap(); shorten(); });
  }

  document.addEventListener("DOMContentLoaded", () => (root.classList.contains("compare") ? compare() : webcam()));
})();
