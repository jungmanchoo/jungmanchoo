"use client";
import { ArrowUp, Camera, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "@/api/client";
import type { CartItem } from "@/api/contract";
import { useAddToCart, useCart, useRemember } from "@/api/queries";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct, useProducts } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { fitLabel, bestFit, measureFit } from "@/features/fit/fit-rules";
import { problemOf } from "@/features/fit/fit-words";
import { shrink } from "@/features/member/shrink";
import { useWork } from "@/features/seller/work-store";
import { useAway } from "@/features/shell/away";
import { type Member, slotOf, useShop } from "@/features/shell/shop-store";
import type { ClerkEvent, ClerkOffer, PageView, PointTarget } from "./agent-contract";
import { ClerkBody, paint } from "./clerk-body";
import { ClerkMotion } from "./clerk-motion";
import { costAt, pickSpot, readObstacles } from "./clerk-spot";
import { type Line, turnOffClerk, useClerk, useClerkOff } from "./clerk-store";
import type { Drop } from "./clerk-types";
import { askAgent, conversationId, seesPhotos } from "./agent-client";
import { CompareCard } from "./compare-card";
import { dropsOf, dropWords, findWith } from "./drop-condition";
import { loadProducts } from "./load-products";
import { betweenSizes, firstWords } from "./practice-agent";
import { cartQuestions, cartWords, keptOffers, kindOn, productOn, screenQuestions, toOffers } from "./screen-questions";

/** 업무 모드에서 말풍선이 차지하는 가장 큰 크기. 가리킬 것을 이 밖으로 옮길 때도 쓴다. */
const deskSize = { wide: 360, tall: 300 };
/** 옷 목록이 있을 때의 말풍선 너비. 옷 여섯 벌이 두 줄로 다 보이게 넓힌다. */
const LIST_WIDE = 440;
/** 결제와 가입처럼 손님이 집중해야 하는 화면에서는 나오지 않는다. */
export const quietPlaces = ["/checkout", "/join", "/login", "/screens"];
/** 스크롤바를 뺀 화면 너비. innerWidth에는 스크롤바가 들어 있어서, 오른쪽 끝에 두면 그 밑으로 들어간다. */
const viewWidth = () => document.documentElement.clientWidth;

const targetSelector = (target: PointTarget) =>
  target.kind === "product" ? `[data-clerk="product:${target.productId}"]` : target.kind === "size" ? `[data-clerk="size:${target.size}"]` : "#sizes";
const isOnScreen = (rect: DOMRect) => rect.width > 0 && rect.top < innerHeight - 80 && rect.bottom > 80 && rect.left >= 0 && rect.right <= viewWidth() + 2;
/** 같은 상품이 여러 번 나오면 지금 화면에 보이는 것을 고른다. */
function findTarget(target: PointTarget): HTMLElement | undefined {
  const all = [...document.querySelectorAll<HTMLElement>(targetSelector(target))].filter((item) => item.getBoundingClientRect().width > 0);
  return all.find((item) => isOnScreen(item.getBoundingClientRect())) ?? all[0];
}
function readPage(path: string): PageView {
  const visible = [...document.querySelectorAll<HTMLElement>('[data-clerk^="product:"]')].filter((item) => isOnScreen(item.getBoundingClientRect()));
  const productId = productOn(path);
  const size = document.querySelector<HTMLElement>('[data-clerk^="size:"][aria-pressed="true"]')?.dataset.clerk?.slice(5) as PageView["size"];
  const colorName = document.querySelector<HTMLElement>('[data-clerk^="color:"]')?.dataset.clerk?.slice(6);
  return { path, productId, size, colorName, visibleProductIds: [...new Set(visible.map((item) => item.dataset.clerk!.slice(8)))] };
}

/** 바닥에서 단추와 글자를 가장 덜 가리는 자리 */
const freeSpot = (wanted: number, y: number, width: number, height: number) => pickSpot(wanted, width, viewWidth(), readObstacles(y + height * 0.1, y + height));

type Side = "left" | "right";
/** 말풍선이 뜨는 높이에 사이즈를 견주는 그림이 보이는지 */
function comparedAt(top: number) {
  const rect = document.querySelector("[data-clerk-avoid]")?.getBoundingClientRect();
  return !!rect && rect.bottom > top && rect.top < innerHeight;
}
/** 화면을 넘겨서 이 높이 위로 올릴 수 있는지. 따라오는 칸(sticky) 안의 것은 칸이 멈추는 자리보다 더 올라가지 않는다. */
function canLift(element: HTMLElement, clear: number) {
  let box: HTMLElement | null = element;
  while (box && getComputedStyle(box).position !== "sticky") box = box.parentElement;
  return !box || element.getBoundingClientRect().bottom - box.getBoundingClientRect().top + parseFloat(getComputedStyle(box).top) <= clear;
}
/** 업무 모드의 말풍선과 껄룩이가 그 구석에서 가리는 단추와 글 칸의 수 */
function hiddenButtons(side: Side, top: number) {
  const wide = deskSize.wide + 16;
  return [...document.querySelectorAll("main button, main input, main select")].filter((item) => {
    const rect = item.getBoundingClientRect();
    return rect.width > 0 && rect.bottom > top && rect.top < innerHeight && (side === "right" ? rect.right > viewWidth() - wide : rect.left < wide);
  }).length;
}

/** 움직임 계산(ClerkMotion)을 화면에 잇는다. spot은 껄룩이가 가려는 자리로, 말풍선이 이 자리를 보고 놓인다. */
function useWalker(isWide: boolean, canStep: boolean, canWander: boolean, away: boolean) {
  const width = isWide ? 136 : 108;
  const button = useRef<HTMLButtonElement>(null);
  const picture = useRef<SVGSVGElement>(null);
  const [motion] = useState(() => new ClerkMotion());
  const [spot, setSpot] = useState({ x: -200, y: 0, ms: 0 });
  const [held, setHeld] = useState(false);
  const goal = useRef({ x: 0, y: 0 });
  motion.width = width;
  const height = motion.height;

  const floor = useCallback(() => innerHeight - height - (isWide ? 2 : 68), [height, isWide]);
  const place = useCallback((x: number, y: number, ms: number) => { goal.current = { x, y }; setSpot({ x, y, ms }); }, []);
  const move = useCallback((x: number, y: number, hurry = false) => {
    if (motion.mode === "held" || motion.mode === "fall") return;
    const safeX = Math.max(4, Math.min(x, viewWidth() - width - 4));
    place(safeX, y, motion.go(safeX, y, hurry));
  }, [motion, place, width]);

  // 처음에는 오른쪽 아래에서 걸어 나온다. 창 크기가 바뀌면 바닥에 다시 선다.
  const isOut = useRef(false);
  useEffect(() => {
    const measure = () => { motion.floor = floor(); motion.bounds = viewWidth(); };
    measure();
    if (!isOut.current) motion.put(viewWidth(), floor());
    const start = setTimeout(() => { isOut.current = true; move(freeSpot(viewWidth() - width - 10, floor(), width, height), floor()); }, 60);
    const settle = () => { measure(); const x = Math.max(4, Math.min(motion.x, viewWidth() - width - 10)); motion.put(x, floor()); place(x, floor(), 0); setHeld(false); };
    motion.onLand = () => { setHeld(false); if (!motion.isMoving || Math.abs(motion.y - floor()) < 2) place(motion.x, motion.y, 0); };
    window.addEventListener("resize", settle);
    return () => { clearTimeout(start); window.removeEventListener("resize", settle); };
  }, [motion, floor, move, place, width, height]);

  useEffect(() => {
    // 다시 켤 때 시각을 새로 재므로, 돌아오면 멈춘 자세에서 그대로 이어진다. 들려 있었으면 바닥에 내려온 다음에 멈춘다.
    if (away && !held) return;
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let before = performance.now();
    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      // 움직임을 줄이도록 설정한 손님에게는 자세만 가끔 바꿔 보여 준다.
      if (isStill) { if (time - before < 400) return; motion.attentive = true; motion.arrive(); for (let count = 0; count < 12; count++) motion.tick(0.1); }
      else motion.tick((time - before) / 1000);
      before = time;
      if (!button.current || !picture.current) return;
      button.current.style.transform = `translate(${motion.x.toFixed(1)}px, ${(motion.y + height - button.current.offsetHeight).toFixed(1)}px)`;
      paint(picture.current, motion.frame());
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [motion, height, away, held]);

  // 할 일이 없으면 가끔 자리를 옮긴다. 손님이 방금 움직였거나 말하는 중이면 가만히 있는다. 먼저 말을 걸었을 때는 비켜서기만 한다.
  useEffect(() => {
    if (!canStep) return;
    let touched = 0;
    let stopped = 0;
    /** 원하는 곳에서 가까운 빈자리와, 그리로 가면 지금보다 덜 가리는 만큼(gain). 0보다 작으면 더 가린다. */
    const look = (wanted: number) => {
      const obstacles = readObstacles(floor() + height * 0.1, floor() + height);
      const x = pickSpot(wanted, width, viewWidth(), obstacles);
      return { x, gain: costAt(goal.current.x, width, obstacles) - costAt(x, width, obstacles) };
    };
    const stepAside = (least = 1) => { const { x, gain } = look(goal.current.x); if (gain >= least) move(x, floor()); };
    // 말을 걸 때는 상품이 늦게 떠서 그사이 글자를 가리게 됐을 수 있다.
    if (!canWander) stepAside();
    // 손님이 스크롤하지 않아도 내용이 늦게 뜨거나 끼워 넣은 화면 안에서 바뀌어 단추나 글을 가리게 될 수 있다. 상품 카드만 바뀐 것으로는 움직이지 않는다.
    const watch = away ? undefined : window.setInterval(() => {
      if (motion.isMoving || Date.now() - touched < 1000) return;
      stepAside(2);
    }, 1500);
    // 화면을 넘긴 뒤에 단추나 글을 가리고 있으면 옆으로 비켜선다.
    const touch = () => {
      touched = Date.now();
      clearTimeout(stopped);
      stopped = window.setTimeout(() => stepAside(), 500);
    };
    const names = ["scroll", "pointerdown", "keydown"] as const;
    names.forEach((name) => window.addEventListener(name, touch, { passive: true }));
    if (canWander) motion.wander = () => {
      if (Date.now() - touched < 3000 || document.activeElement?.matches("input, textarea, select")) return;
      const step = (120 + Math.random() * 420) * (Math.random() < 0.5 ? -1 : 1);
      const next = goal.current.x + step;
      const { x, gain } = look(next < 8 || next > viewWidth() - width - 8 ? goal.current.x - step : next);
      // 좁은 화면에서는 어디로 가도 지금보다 더 가릴 수 있다. 그럴 때는 그대로 있는다.
      if (gain >= 0) move(x, floor());
    };
    return () => { motion.wander = null; clearInterval(watch); clearTimeout(stopped); names.forEach((name) => window.removeEventListener(name, touch)); };
  }, [canStep, canWander, away, motion, floor, move, width, height]);

  return { spot, goal, motion, button, picture, held, setHeld, move, floor, width, height };
}

/** 담은 옷 가운데 치수에 맞지 않는 옷. 수선이나 색만 다르게 담은 같은 사이즈는 한 번만 센다. */
function misfitsIn(cart: CartItem[], { body, preference, measuredParts = [], photoParts = [] }: Member) {
  const misfits = new Map<string, Parameters<typeof cartWords>[0][number]>();
  const known: string[] = [...measuredParts, ...photoParts];
  const girths: Record<string, string> = { 허리: "waistGirthCm", 엉덩이: "hipGirthCm", 가슴: "chestGirthCm" };
  for (const { product, size } of cart) {
    const garment = product.sizes.find((one) => one.size === size);
    const fit = garment && measureFit(body, garment, preference);
    if (fit?.known && !fit.wearable) misfits.set(`${product.id} ${size}`, { name: product.name, size, problem: problemOf(fit), isGuessed: fit.lines.some(({ label, text }) => (text === "작음" || text === "큼") && !known.includes(girths[label])) });
  }
  return [...misfits.values()];
}

export function ClerkCompanion() {
  const path = usePathname();
  const router = useRouter();
  const addToCart = useAddToCart();
  const remember = useRemember();
  const clerk = useClerk();
  const { lines, open, resting, working, target, request, requestPath, askedOn, sizes, shooed, add, set } = clerk;
  const kind = kindOn(path, useSearchParams().get("kind"));
  /** 지금 화면. 같은 주소라도 고른 종류가 바뀌면 다른 화면으로 본다. */
  const screen = `${path} ${kind ?? ""}`;
  const fitted = useShop(({ member, personalized }) => (personalized ? member : null));
  const cart = useCart().data;
  const cartNudge = path === "/cart" && cart && fitted ? cartWords(misfitsIn(cart, fitted)) : null;
  const isQuiet = quietPlaces.includes(path);
  const [isWide, setIsWide] = useState(true);
  const away = useAway();
  const [nudge, setNudge] = useState<{ text: string; offers: ClerkOffer[] } | null>(null);
  /** 업무 모드. 손님이 물어보면 화면 구석으로 가서 일하고, 말풍선을 닫으면 끝난다. */
  const [desk, setDesk] = useState(false);
  const { spot, goal, motion, button, picture, held, setHeld, move, floor, width, height } = useWalker(isWide, !resting && !open && !target, !resting && !open && !nudge && !target, away);
  const pathNow = useRef(path);
  pathNow.current = path;
  const screenNow = useRef(screen);
  screenNow.current = screen;

  useEffect(() => {
    const wide = matchMedia("(min-width: 1024px)");
    const update = () => setIsWide(wide.matches);
    update();
    wide.addEventListener("change", update);
    return () => wide.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const follow = (event: PointerEvent) => { if (event.pointerType === "mouse") motion.notice(event.clientX, event.clientY); };
    window.addEventListener("pointermove", follow, { passive: true });
    return () => window.removeEventListener("pointermove", follow);
  }, [motion]);
  useEffect(() => { motion.attentive = open || !!nudge; }, [motion, open, nudge]);
  useEffect(() => { if (!open) setDesk(false); }, [open]);
  // 보통은 오른쪽 구석. 왼쪽이 단추를 뚜렷이 덜 가리면 왼쪽으로 간다.
  const goToCorner = useCallback((only?: Side) => {
    const top = floor() - deskSize.tall;
    // 사이즈를 물어볼 때 견주던 그림을 덮지 않는다. 오른쪽 단추는 가려도 답에 담기와 입어 보기가 함께 나온다.
    const side = only ?? (isWide && !comparedAt(top) && hiddenButtons("left", top) + 1 < hiddenButtons("right", top) ? "left" : "right");
    motion.aim = side === "right" ? 1 : -1;
    move(side === "right" ? viewWidth() - width * 1.14 : width * 0.16, floor(), true);
  }, [motion, move, floor, width, isWide]);
  useEffect(() => { motion.desk = desk; if (desk) goToCorner(); }, [motion, desk, goToCorner]);
  // 쉬러 갈 때는 오른쪽 구석으로 걸어가 웅크린다.
  useEffect(() => { if (resting) move(freeSpot(viewWidth() - width - 8, floor(), width, height), floor()); }, [resting, move, floor, width, height]);
  useEffect(() => motion.keep(resting ? "sleep" : target ? "point" : working ? "work" : null), [motion, resting, target, working]);

  /** 지금 듣고 있는 답. 손님이 새로 말하면 멈춘다. */
  const listening = useRef<AbortController | null>(null);
  // 답하는 중에 끄면 듣던 답도 멈춘다. 판매자 센터처럼 껄룩이가 없는 화면으로 갈 때는 끝까지 듣는다.
  useEffect(() => () => { if (useClerkOff.getState().off) listening.current?.abort(); }, []);
  const listen = useCallback(async (text: string, answer: (signal: AbortSignal) => AsyncGenerator<ClerkEvent>, photo?: string) => {
    listening.current?.abort();
    const mine = new AbortController();
    listening.current = mine;
    setNudge(null);
    setDesk(true);
    set({ open: true, target: null, working: "듣고 있어요", askedOn: screenNow.current });
    add({ from: "guest", text, path: pathNow.current, photo });
    let said = null as Omit<Line, "id"> | null;
    let hasShown = false;
    const show = () => { if (said) { add(said); hasShown = true; said = null; } };
    try {
      for await (const event of answer(mine.signal)) {
        if (mine.signal.aborted) return;
        // 옷을 찾은 뒤에 할 일이 남았으면, 기다리는 동안 볼 수 있게 찾은 옷부터 보여 준다.
        if (event.type === "working") { if (said?.productIds || said?.compare) show(); set({ working: event.text }); }
        else if (event.type === "go") router.push(event.path);
        else if (event.type === "point") set({ target: event.target });
        else if (event.type === "say") { show(); said = { from: "clerk", text: event.text, basis: event.basis }; }
        else if (event.type === "products") {
          await loadProducts(event.productIds);
          said = { from: "clerk", text: "", ...said, productIds: event.productIds };
        }
        else if (event.type === "compare") {
          await loadProducts(event.productIds);
          said = { from: "clerk", text: "", ...said, compare: event };
        }
        else if (event.type === "offer") said = { from: "clerk", text: "", ...said, offers: event.offers };
        else if (event.type === "notFound") said = { from: "clerk", text: "", ...said, drops: await dropsOf(event.conditions) };
      }
      if (mine.signal.aborted) return;
      show();
    } catch (error) {
      if (mine.signal.aborted) return;
      console.warn(error);
      show();
      add({ from: "clerk", text: hasShown ? "죄송해요, 답하다가 끊겼어요. 다시 말씀해 주시겠어요?" : "죄송해요, 잠깐 못 들었어요. 다시 말씀해 주시겠어요?" });
    } finally {
      if (listening.current === mine) { listening.current = null; set({ working: "" }); }
    }
  }, [add, router, set]);
  const ask = useCallback(async (words: string, photo?: string) => {
    const text = words.trim();
    if (text || photo) await listen(text, (signal) => askAgent({ conversationId: conversationId(), text, imageUrls: photo ? [photo] : [], page: readPage(pathNow.current) }, signal), photo);
  }, [listen]);
  const dropCondition = ({ condition, left }: Drop) => void listen(`${dropWords(condition)} 찾아 줘`, (signal) => findWith(left, signal));

  // 다른 화면의 단추가 부탁한 말. 로그인 화면처럼 껄룩이가 없는 곳에서는 나올 때까지 기다리고, 다시 묻는 말은 처음 물은 화면에서만 묻는다.
  useEffect(() => {
    if (!request || isQuiet) return;
    set({ request: "", requestPath: "" });
    if (!requestPath || requestPath === path) void ask(request);
  }, [request, requestPath, isQuiet, path, ask, set]);
  // 다른 화면으로 가면 가리키던 것을 거둔다.
  useEffect(() => {
    setNudge(null);
    set({ target: null });
    // 새 화면이 그려진 뒤에 단추를 가리지 않는 자리로 옮긴다.
    const settle = setTimeout(() => { if (useClerk.getState().target) return; if (motion.desk) goToCorner(); else move(freeSpot(goal.current.x, floor(), width, height), floor()); }, 900);
    return () => clearTimeout(settle);
  }, [path, set, motion, move, goToCorner, floor, goal, width, height]);

  // 가리킬 것이 정해지면 구석에 선 채로 그쪽을 가리키고, 껄룩이나 말풍선에 가려지는 것은 보이는 곳으로 옮긴다.
  useEffect(() => {
    if (!target) return;
    let element: HTMLElement | undefined;
    let settled = 0;
    let goalTop: number | null = null;
    const goBack = () => { if (goalTop !== null && Math.abs(scrollY - goalTop) > 120) set({ target: null }); };
    const timer = window.setTimeout(() => {
      element = findTarget(target);
      if (!element) return set({ target: null });
      const top = 84;
      const wide = isWide ? deskSize.wide + 24 : viewWidth();
      const clear = floor() - deskSize.tall - 20;
      // 견주는 그림을 남기려고 왼쪽을 피하지만, 오른쪽에서 끝내 가려질 것이면 누를 수 있게 왼쪽에 선다.
      // clear에는 여유가 20px 들어 있어서, 12px까지는 넘어도 말풍선에 닿지 않는다.
      const keepsPicture = canLift(element, clear + 12);
      const isHidden = (rect: DOMRect, side: Side) => rect.bottom > clear && (side === "right" ? rect.right > viewWidth() - wide : rect.left < wide || (keepsPicture && comparedAt(clear)));
      const before = element.getBoundingClientRect();
      const isSeen = before.top >= top && before.bottom <= innerHeight - 8 && (!isHidden(before, "right") || !isHidden(before, "left"));
      // 다 들어갈 자리가 없으면 윗부분부터 보여 준다.
      if (!isSeen) window.scrollBy({ top: Math.min(before.top - top, before.bottom - clear), behavior: "smooth" });
      settled = window.setTimeout(() => {
        if (!element) return;
        goalTop = scrollY;
        element.classList.add("clerk-aim");
        const rect = element.getBoundingClientRect();
        goToCorner(isHidden(rect, "right") === isHidden(rect, "left") ? undefined : isHidden(rect, "right") ? "left" : "right");
        motion.aim = rect.left + rect.width / 2 < goal.current.x + width / 2 ? 1 : -1;
      }, isSeen ? 0 : 650);
    }, 60);
    window.addEventListener("scroll", goBack, { passive: true });
    return () => { clearTimeout(timer); clearTimeout(settled); window.removeEventListener("scroll", goBack); element?.classList.remove("clerk-aim"); };
  }, [target, goToCorner, floor, set, goal, width, isWide, motion]);

  // 먼저 말 걸기: 상품을 6초 넘게 보고 있거나(사이즈를 견주는 그림이 보일 때는 빼고), 두 사이즈를 번갈아 눌러 보거나, 장바구니에 맞지 않는 옷이 있을 때. 손님이 두 번 닫으면 그만한다.
  const spoken = useRef(new Set<string>());
  const productId = path.match(/^\/products\/(.+)/)?.[1];
  const canSpeak = !resting && !isQuiet && shooed < 2;
  useEffect(() => {
    if (!canSpeak || !productId || open || away || spoken.current.has(productId)) return;
    const timer = setInterval(() => {
      // 견주는 그림을 덮으면서까지 먼저 말하지 않는다. 화면을 넘기면 다시 본다.
      if (comparedAt(floor() - deskSize.tall)) return;
      clearInterval(timer);
      const words = firstWords(findProduct(productId), readPage(path).colorName);
      spoken.current.add(productId);
      if (words) setNudge(words);
    }, 6000);
    return () => clearInterval(timer);
  }, [canSpeak, productId, open, away, floor]);
  // 장바구니에서는 맞지 않는 옷이 있을 때만, 한 번만 말한다. 그 옷을 빼면 말도 거둔다.
  // 장바구니에서 껄룩이를 열었으면 같은 질문을 이미 보았으니 먼저 말하지 않는다.
  useEffect(() => { if (open && path === "/cart") spoken.current.add("cart"); }, [open, path]);
  useEffect(() => {
    if (!canSpeak || !cartNudge || open || away || spoken.current.has("cart")) return;
    const timer = setTimeout(() => { spoken.current.add("cart"); setNudge({ text: cartNudge, offers: toOffers([cartQuestions[0]]) }); }, 6000);
    return () => clearTimeout(timer);
  }, [canSpeak, cartNudge, open, away]);
  useEffect(() => () => { if (cartNudge) setNudge(null); }, [cartNudge]);
  useEffect(() => {
    if (!canSpeak || !sizes || sizes.productId !== productId || open) return;
    const [a, b, c] = sizes.picked.slice(-3);
    if (!c || a !== c || a === b || spoken.current.has(`sizes:${productId}`)) return;
    spoken.current.add(`sizes:${productId}`);
    spoken.current.add(productId);
    const product = findProduct(productId);
    const words = product && betweenSizes(product, b, c, readPage(path).colorName);
    if (words) setNudge(words);
  }, [sizes, canSpeak, productId, open]);

  const take = async (offer: ClerkOffer) => {
    setNudge(null);
    if (offer.kind === "say") return void ask(offer.label);
    if (offer.kind === "open") { if (offer.path === "/join" || offer.path === "/login") useShop.getState().set({ returnTo: path }); set({ open: false }); return router.push(offer.path); }
    if (offer.kind === "askSeller") { useWork.getState().askSeller(offer.productId, offer.topic, offer.title, offer.question); return add({ from: "clerk", text: "판매자님께 여쭤봤어요. 답이 오면 마이페이지의 내 질문에 넣어 둘게요." }); }
    if (offer.kind === "remember") {
      if (remember.isPending) return;
      return remember.mutate(offer.memory, {
        onSuccess: ({ text }) => { motion.soon("cheer"); add({ from: "clerk", text: `“${text}” 기억해 뒀어요. 마음이 바뀌면 마이페이지에서 지울 수 있어요.`, offers: [{ kind: "open", label: "기억한 것 보기", path: "/me/memories" }] }); },
        // 로그인하고 돌아오면 같은 단추를 다시 누를 수 있게 남겨 둔다.
        onError: (error) => add(error instanceof ApiError && error.status === 401
          ? { from: "clerk", text: "로그인하시면 다음에 오셔도 기억해 둘 수 있어요.", offers: [{ kind: "open", label: "로그인", path: "/login" }, { kind: "open", label: "회원가입", path: "/join" }, offer] }
          : { from: "clerk", text: `기억하지 못했어요. ${error.message}`, offers: [offer] }),
      });
    }
    if (offer.kind === "wear") {
      listening.current?.abort();
      const mine = new AbortController();
      listening.current = mine;
      set({ working: "옷을 가져오고 있어요" });
      await loadProducts([offer.item.productId]);
      // 기다리는 동안 손님이 새로 말했거나 다른 화면으로 갔으면 옷장으로 데려가지 않는다.
      if (mine.signal.aborted) return;
      listening.current = null;
      set({ working: "" });
      if (pathNow.current !== path) return;
      const product = findProduct(offer.item.productId);
      if (!product) return add({ from: "clerk", text: "옷을 불러오지 못했어요. 다시 눌러 주시겠어요?", offers: [offer] });
      useShop.getState().wear(slotOf(product.kind), offer.item);
      set({ open: false, target: null });
      return router.push("/closet");
    }
    setDesk(true);
    set({ open: true });
    addToCart.mutate(offer.item, {
      onSuccess: () => { motion.soon("cheer"); add({ from: "clerk", text: `${offer.item.colorName} ${offer.item.size} 사이즈를 장바구니에 담았어요.${offer.item.hemCutCm ? ` 밑단은 ${offer.item.hemCutCm}cm 줄이는 걸로 넣었어요.` : ""}`, offers: [{ kind: "open", label: "장바구니 보기", path: "/cart" }] }); },
      onError: (error) => add({ from: "clerk", text: `담지 못했어요. ${error.message}` }),
    });
  };

  // 끌어서 옮기기. 거의 움직이지 않았으면 누른 것으로 본다.
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const drop = () => { if (drag.current?.moved) motion.release(); };
  useEffect(() => { if (away) motion.release(); }, [away, motion]);
  const grab = (event: ReactPointerEvent) => { if (event.button !== 0) return; drag.current = { x: event.clientX, y: event.clientY, moved: false }; event.currentTarget.setPointerCapture(event.pointerId); };
  const pull = (event: ReactPointerEvent) => {
    // 끄는 중에 오른쪽 단추를 누르거나 창 밖에서 놓으면 놓았다는 신호가 오지 않을 때가 있다. 왼쪽 단추만 눌린 상태가 아니면 놓은 것으로 본다.
    if (event.buttons !== 1) drop();
    if (!(event.buttons & 1)) drag.current = null;
    const start = drag.current;
    if (!start) return motion.pet(Math.hypot(event.movementX, event.movementY));
    if (!start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
    if (!start.moved) { start.moved = true; setHeld(true); set({ target: null }); motion.grab(event.clientX, event.clientY); }
    motion.pull(event.clientX, event.clientY);
  };
  const press = () => {
    const moved = drag.current?.moved;
    drag.current = null;
    if (moved) return;
    setNudge(null);
    set(resting ? { resting: false, open: true } : { open: !open, target: null });
  };

  if (isQuiet) return null;
  const shown = desk ? lines.slice(lines.findLastIndex((line) => line.from === "guest") + 1) : lines;

  return (
    <aside aria-label="점원 껄룩이">
      <button ref={button} id="clerk-cat" type="button" aria-label={resting ? "쉬는 껄룩이 부르기" : "껄룩이에게 말하기"} aria-expanded={open} onPointerDown={grab} onPointerMove={pull} onPointerUp={drop} onPointerCancel={() => { drop(); drag.current = null; }} onLostPointerCapture={drop} onClick={press}
        className={`fixed left-0 top-0 [view-transition-name:clerk] touch-none overflow-visible !scale-100 cursor-grab active:cursor-grabbing ${held ? "z-50" : "z-40"}`}
        style={{ width, height: resting && !held ? height * 0.5 : height, transform: "translateX(-300px)" }}>
        <span className="absolute inset-x-0 bottom-0 block" style={{ height }}><ClerkBody ref={picture} className="size-full" /></span>
      </button>
      {(open || nudge) && !resting && !held && (
        <Bubble key={open ? "talk" : "nudge"} spot={spot} width={width} height={height} isWide={isWide} desk={desk} hasList={shown.some(({ productIds, compare }) => productIds || compare)}>
          {open
            ? <Talk lines={shown} working={working} path={path} questions={toOffers(screenQuestions(path, kind, !!fitted, !!cart?.length))} hasMoved={askedOn !== screen} desk={desk} onAsk={ask} onTake={take} onDrop={dropCondition} onClose={() => set({ open: false, target: null })} onRest={() => set({ open: false, target: null, resting: true })}
                // 누른 단추가 사라지므로, 키보드를 쓰는 손님은 다시 켜는 단추에서 이어 간다.
                onOff={() => { turnOffClerk(); requestAnimationFrame(() => document.getElementById("clerk-on")?.focus()); }} />
            : nudge && <div aria-live="polite" className="p-4 pr-12"><p className="text-[17px]">{nudge.text}</p><Offers offers={nudge.offers} onTake={take} /><CloseButton label="닫기" onClick={() => { setNudge(null); set({ shooed: shooed + 1 }); }} /></div>}
        </Bubble>
      )}
    </aside>
  );
}

const CloseButton = ({ label, onClick }: { label: string; onClick: () => void }) => <button type="button" aria-label={label} onClick={onClick} className="absolute right-1 top-1 grid size-11 place-items-center rounded-full hover:bg-stone-100"><X size={20} /></button>;

/** 껄룩이 곁에 뜨는 말풍선. 업무 모드에서는 구석에 작게 붙고, 옷 목록이 있으면 커진다. */
function Bubble({ spot, width, height, isWide, desk, hasList, children }: { hasList: boolean; spot: { x: number; y: number; ms: number }; width: number; height: number; isWide: boolean; desk: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(0);
  useLayoutEffect(() => {
    if (!box.current) return;
    const watcher = new ResizeObserver(([entry]) => setTall(entry.target.getBoundingClientRect().height));
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);
  // 껄룩이가 움직일 때만 따라 움직이고, 글이 늘어날 때는 바로 자리를 잡는다.
  // 껄룩이의 자리가 정해지기 전(spot.y가 0)에는 화면 왼쪽 위에 보이지 않게 숨기고, 정해지면 미끄러지지 않고 그 자리에 바로 나온다.
  const isReady = tall > 0 && spot.y > 0;
  const placed = useRef(spot.y > 0 ? spot : null);
  const isMoving = placed.current !== null && placed.current !== spot;
  useEffect(() => { if (isReady) placed.current = spot; }, [spot, isReady]);
  const wide = Math.min(isWide ? (hasList ? LIST_WIDE : desk ? deskSize.wide : 380) : 420, viewWidth() - 16);
  const x = Math.max(8, Math.min(spot.x + width / 2 - wide * 0.7, viewWidth() - wide - 8));
  const y = Math.max(8, spot.y - tall - 10);
  const room = spot.y - 20;
  return (
    <div className="fixed left-0 top-0 z-40 [view-transition-name:clerk-talk]" style={{ width: wide, transform: `translate(${x}px, ${y}px)`, transition: isMoving ? `transform ${Math.min(spot.ms, 900)}ms ease-out` : "none", visibility: isReady ? "visible" : "hidden" }}>
      <div ref={box} className={`relative flex flex-col overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_10px_30px_rgb(0_0_0/0.16)] ${spot.x > viewWidth() / 2 ? "ml-auto" : ""}`} style={{ maxHeight: Math.max(170, Math.min(room, desk && !hasList ? deskSize.tall : isWide ? 520 : 440)) }}>{children}</div>
    </div>
  );
}

const Offers = ({ offers, onTake }: { offers: ClerkOffer[]; onTake: (offer: ClerkOffer) => void }) => offers.length > 0 && (
  <div className="mt-3 flex flex-wrap gap-2">{offers.map((offer) => <button key={offer.label} type="button" onClick={() => onTake(offer)} className={`min-h-11 rounded-full border-2 border-ink px-4 font-bold ${offer.kind === "say" ? "bg-white hover:bg-stone-100" : "bg-sun hover:bg-[#ffcb2e]"}`}>{offer.label}</button>)}</div>
);

/** 누르면 그 조건을 빼고 다시 찾는다. */
const Drops = ({ drops, onDrop }: { drops: Drop[]; onDrop: (drop: Drop) => void }) => (
  <div role="group" aria-label="뺄 조건 고르기" className="mt-3 flex flex-wrap gap-2">{drops.map((drop) => <button key={drop.condition} type="button" aria-label={`${dropWords(drop.condition)} 다시 찾기`} onClick={() => onDrop(drop)} className="flex min-h-11 items-center gap-1.5 rounded-full border-2 border-ink bg-white pl-4 pr-3 font-bold hover:bg-stone-100">{drop.condition}<X size={18} aria-hidden /></button>)}</div>
);

/** 보낼 사진의 긴 쪽. 옷을 알아보는 데는 이만하면 된다. */
const PHOTO_SIDE = 1024;

function Talk({ lines, working, path, questions, hasMoved, desk, onAsk, onTake, onDrop, onClose, onRest, onOff }: { lines: Line[]; working: string; path: string; /** 지금 화면에 맞는 질문 */ questions: ClerkOffer[]; /** 마지막으로 말한 뒤 다른 화면으로 옮겼는지 */ hasMoved: boolean; desk: boolean; onAsk: (text: string, photo?: string) => void; onTake: (offer: ClerkOffer) => void; onDrop: (drop: Drop) => void; onClose: () => void; onRest: () => void; onOff: () => void }) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [problem, setProblem] = useState("");
  const choose = async (file: File) => {
    setProblem("");
    try {
      setPhoto(shrink(await createImageBitmap(file), PHOTO_SIDE));
      field.current?.focus({ preventScroll: true });
    } catch {
      setProblem("이 사진을 열지 못했어요. JPG나 PNG 사진을 골라 주세요.");
    }
  };
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  // 휴대폰에서는 자판이 바로 올라오지 않게 넓은 화면에서만 글 칸에 커서를 둔다.
  useEffect(() => { if (matchMedia("(min-width: 1024px)").matches) field.current?.focus({ preventScroll: true }); }, []);
  // 업무 모드에서는 답의 첫 줄부터 읽게 둔다.
  useEffect(() => { if (end.current && !desk) end.current.scrollTop = end.current.scrollHeight; }, [lines.length, working, desk]);
  // 답을 보던 중에 화면을 옮기면 새 화면의 질문이 보이게 내린다. 옮긴 뒤에 온 답은 첫 줄부터 읽게 둔다.
  const showsNew = hasMoved && lines.length > 0 && !working;
  const isReading = useRef(false);
  useEffect(() => { if (showsNew && isReading.current && end.current) end.current.scrollTop = end.current.scrollHeight; }, [showsNew, path]);
  useEffect(() => { isReading.current = !working; }, [working]);
  return (
    <>
      {desk ? <CloseButton label="말풍선 닫기" onClick={onClose} /> : <div className="flex shrink-0 items-center justify-between pl-4 pr-1 pt-1"><b>껄룩이</b><span className="flex items-center"><button type="button" onClick={onRest} className="min-h-11 rounded-full px-3 text-[15px] text-stone-600 hover:bg-stone-100">쉬게 하기</button><button type="button" onClick={onOff} className="min-h-11 rounded-full px-3 text-[15px] text-stone-600 hover:bg-stone-100">끄기</button><button type="button" aria-label="말풍선 닫기" onClick={onClose} className="grid size-11 place-items-center rounded-full hover:bg-stone-100"><X size={20} /></button></span></div>}
      <div ref={end} aria-live="polite" className={`grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto overscroll-contain px-4 pb-1 ${desk ? "pr-12 pt-3" : ""}`}>
        {lines.length === 0 && !working && <div><p className="text-[17px]">어서 오세요! 어떤 옷 찾으세요?</p><Offers offers={questions} onTake={onTake} /></div>}
        {lines.map((line, index) => line.from === "guest"
          ? <p key={line.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-2 text-white">{line.photo && <img src={line.photo} alt="보낸 사진" className="my-1 max-h-40 rounded-xl" />}{line.text}</p>
          : <div key={line.id}>
              {line.text && <p className="text-[17px]">{line.text}</p>}
              {line.basis && <p className="mt-1 text-[15px] text-stone-600"><b>{line.basis.label}</b> {line.basis.value}</p>}
              {line.productIds && <Found ids={line.productIds} isWide={desk} />}
              {line.compare && <CompareCard card={line.compare} isWide={desk} />}
              {line.offers && index === lines.length - 1 && !working && <Offers offers={keptOffers(line.offers, hasMoved)} onTake={onTake} />}
              {!!line.drops?.length && index === lines.length - 1 && !working && <Drops drops={line.drops} onDrop={onDrop} />}
            </div>)}
        {showsNew && <div><p className="text-[15px] text-stone-600">이 화면에서는 이렇게 물어보세요</p><Offers offers={questions} onTake={onTake} /></div>}
        {working && <p className="text-[17px] text-stone-600">{working}<span aria-hidden className="clerk-dots" /></p>}
      </div>
      {problem && <p role="alert" className="shrink-0 px-4 pt-2 text-[15px] font-bold">{problem}</p>}
      {photo && (
        <div className="flex shrink-0 items-center gap-3 px-4 pt-2">
          <img src={photo} alt="보낼 사진" className="size-14 rounded-xl bg-stone-100 object-cover" />
          <p className="min-w-0 flex-1 text-[13px] leading-snug text-stone-600">옷을 알아보려고 외부 AI 서비스에 보내요. 떼껄룩에는 저장하지 않아요.</p>
          <button type="button" aria-label="사진 빼기" onClick={() => setPhoto(undefined)} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-stone-100"><X size={20} aria-hidden /></button>
        </div>
      )}
      <form className="flex shrink-0 gap-2 p-3" onSubmit={(event) => { event.preventDefault(); if (!text.trim() && !photo) return; onAsk(text, photo); setText(""); setPhoto(undefined); setProblem(""); }}>
        {seesPhotos && (
          <label className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full border-2 border-stone-300 hover:bg-stone-100 focus-within:outline-3 focus-within:outline-offset-2"><Camera size={22} aria-hidden />
            <input type="file" accept="image/*" aria-label="사진으로 찾기" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void choose(file); }} />
          </label>
        )}
        <input ref={field} id="clerk-say" aria-label="껄룩이에게 할 말" maxLength={100} autoComplete="off" placeholder={path.startsWith("/products/") ? "이 옷이 궁금하세요?" : "소개팅 때 입을 바지"} value={text} onChange={(event) => setText(event.target.value)} className="field !h-12 min-w-0 flex-1 !rounded-full !text-base" />
        <button type="submit" aria-label="말하기" disabled={!text.trim() && !photo} className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-white disabled:bg-stone-300"><ArrowUp size={22} /></button>
      </form>
    </>
  );
}

function Found({ ids, isWide }: { ids: string[]; /** 닫기 단추 옆까지 넓힌다. */ isWide: boolean }) {
  useProducts(); // 늦게 온 옷도 오는 대로 보여 준다.
  const member = useShop((state) => state.member);
  return (
    <ul className={`mt-2 grid grid-cols-3 gap-2 ${isWide ? "-mr-8" : ""}`}>
      {ids.map((id) => {
        const product = findProduct(id);
        return product && (
          <li key={id} className="min-w-0"><Link href={`/products/${id}`} className="press-card block h-full rounded-xl border-2 border-stone-200 p-1.5 text-[15px] leading-snug hover:border-ink">
            <span className="block h-16 rounded-lg bg-[#f1efec] p-1"><ProductPicture product={product} className="size-full" /></span>
            <b className="mt-1 line-clamp-2 break-words">{product.name}</b>
            <span className="block truncate">{won(product.salePrice)}</span>
            {member && <span className="block font-bold">{fitLabel(bestFit(member.body, product, member.preference))}</span>}
          </Link></li>
        );
      })}
    </ul>
  );
}
