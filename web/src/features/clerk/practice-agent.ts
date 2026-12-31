import { api } from "@/api/client";
import type { NewMemory } from "@/api/contract";
import type { Product, Size } from "@/features/catalog/catalog-types";
import { allProducts, findProduct } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { bestFit, hemToSuggest } from "@/features/fit/fit-rules";
import { fitReason, problemOf, sizeSubject } from "@/features/fit/fit-words";
import { sitAdvice } from "@/features/fit/sit-fit";
import { useWork } from "@/features/seller/work-store";
import { exampleGuest, slotOf, useShop } from "@/features/shell/shop-store";
import type { ClerkEvent, ClerkOffer, ClerkRequest } from "./agent-contract";
import { answerCart } from "./answer-cart";
import { answerQuestion } from "./answer-question";
import type { Wish } from "./clerk-types";
import { cartQuestions, isListQuestion, kindOn, screenQuestions, toOffers } from "./screen-questions";
import { colorOf, findClothes, namesClothes, readTaste, readWish, wishLabels } from "./find-clothes";

/* 언어 모델을 붙이기 전까지 껄룩이 노릇을 하는 규칙. 서버의 에이전트가 생기면 이 파일을 지운다. */

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const places: { words: RegExp; path: string; name: string }[] = [
  { words: /장바구니/, path: "/cart", name: "장바구니" },
  { words: /옷장|피팅룸/, path: "/closet", name: "내 옷장" },
  { words: /배송|주문 ?내역|언제 와/, path: "/me/orders", name: "주문 내역" },
  { words: /쿠폰/, path: "/me/coupons", name: "쿠폰" },
  { words: /세일/, path: "/list/sale", name: "세일" },
  { words: /랭킹|인기/, path: "/list/ranking", name: "랭킹" },
];
/** 이어지는 말("더 싼 거")을 알아들으려고 기억하는 앞의 조건 */
let wish: Wish = {};
let shown: Product[] = [];
/** 이번 대화에서 들은 취향. 손님이 "기억해 줘"를 누르지 않아도 이 창에서는 지킨다. */
let heard: NewMemory[] = [];
/** 위의 기억이 어느 대화의 것인지. 로그아웃하면 대화 번호가 바뀐다. */
let talk = "";

function buyOffers(product: Product, colorName = product.colors[0].name): ClerkOffer[] {
  const { member } = useShop.getState();
  if (!member) return [{ kind: "open", label: "내 치수 알려 주기", path: "/join" }];
  const fit = bestFit(member.body, product, member.preference);
  if (!fit.wearable) return [{ kind: "say", label: "비슷한 옷 찾아 줘" }];
  const { size } = fit.garment;
  // 밑단을 줄이면 교환과 반품이 안 되므로 줄이지 않고 담는다. 줄일지는 장바구니에서 손님이 고른다.
  return [
    { kind: "wear", label: `${colorName} ${size} 입어 보기`, item: { productId: product.id, size, colorName, hemCutCm: hemToSuggest(fit) } },
    { kind: "addToCart", label: `${colorName} ${size} 담기`, item: { productId: product.id, size, colorName, hemCutCm: 0 } },
  ];
}

/** "이 바지랑 어울리는 니트"에서 지금 보고 있는 옷을 가리키는 말을 뺀다. */
const withoutThis = (text: string) => text.replace(/(^|\s)(이 \S+|이거\S*|이건)/g, " ");

/** 상품 화면에서는 다른 옷을 찾는 말인지, 보고 있는 옷을 묻는 말인지 가린다. */
function wantsOtherClothes(text: string) {
  const isNamed = namesClothes(withoutThis(text));
  const asksOption = /사이즈|(^|\s|다른|무슨|어떤)(색|컬러)/.test(text);
  if (/사이즈\S? ?(좀 )?(추천|찾|골라|보여)/.test(text) || (!isNamed && asksOption)) return false;
  if (/추천|찾|골라|더 ?싼|저렴|말고|(다른|어울리는) ?(거|걸|것|상품)(?!까| ?같[아은애네지나습])/.test(text)) return true;
  if (!isNamed) return false;
  if (/보여|다른|어울리는/.test(text)) return true;
  // "바지 뭐 있어요?"는 찾는 말이고, "바지 밑단 줄일 수 있어요?"나 "니트 색 뭐 있어요?"는 묻는 말이다.
  return /있(어|을|나)/.test(text) && !asksOption && !/(수|들어|스판|주머니|안감|지퍼|기모|단추)[이가도은는]? ?있(어|을|나)/.test(text);
}

/** 상품 화면에서 찾는 조건. "이 바지 말고 다른 거"처럼 대신할 옷을 찾으면 보고 있는 옷과 같은 종류에서 새로 찾는다. */
function wishAbout(text: string, product: Product): Wish {
  const rest = withoutThis(text);
  // "어울리는 거 보여 줘"는 함께 입을 옷을 찾는 말이라, 아래옷이면 상의를, 윗옷이면 바지를 찾는다.
  if (/어울리는/.test(text) && !namesClothes(rest)) return readWish(rest, { kind: slotOf(product.kind) === "bottom" ? "top" : "pants" }, []);
  const isInstead = /말고|보다|더 ?싼|저렴|다른 ?(거|걸|것|상품)/.test(text) && (rest !== text || !wish.kind);
  return isInstead ? readWish(rest, { kind: product.kind }, [product]) : readWish(rest, wish, shown);
}

export async function* practiceAgent({ conversationId, text, page }: ClerkRequest): AsyncGenerator<ClerkEvent> {
  if (conversationId !== talk) { talk = conversationId; wish = {}; shown = []; heard = []; }
  const { member, account, personalized } = useShop.getState();
  const product = page.productId ? findProduct(page.productId) : undefined;
  await pause(350);

  const aboutCart = cartQuestions.find((question) => question === text);
  if (aboutCart) return yield* answerCart(aboutCart, member);

  const place = places.find(({ words }) => words.test(text));
  const wantsPlace = place && /가 ?줘|가자|갈래|보여|열어|어디/.test(text) && !(product && /담아|넣어/.test(text));
  if (wantsPlace) {
    yield { type: "go", path: place.path };
    yield { type: "say", text: `${place.name} 여기 있어요.` };
    return;
  }

  const taste = readTaste(text);
  if (taste) {
    heard = [taste, ...heard];
    yield { type: "say", text: taste.likes ? "좋아하시는군요! 옷을 고를 때 먼저 보여 드릴게요. 다음에 오셔도 기억할까요?" : "네, 이제 다른 옷부터 보여 드릴게요. 다음에 오셔도 기억할까요?" };
    yield { type: "offer", offers: [{ kind: "remember", label: "기억해 줘", memory: taste }] };
    return;
  }
  // 저장한 취향은 로그인했고 맞춤 추천을 켠 손님에게만 쓴다. 방금 들은 말은 누구에게나 지킨다.
  // 저장한 취향을 못 읽어도 옷은 골라 준다.
  const saved: NewMemory[] = (account || member) && personalized ? await api.memories().then(({ items }) => items, () => []) : [];
  const memories = [...heard, ...saved];

  if (product && /비슷한/.test(text)) {
    const kind = product.kind;
    const alike = findClothes(allProducts().filter(({ id }) => id !== product.id), { kind }, member, memories);
    yield { type: "working", text: "비슷한 옷을 찾고 있어요" };
    await pause(700);
    yield { type: "say", text: alike.length ? "이 옷들은 어떠세요?" : "비슷한 옷을 못 찾았어요." };
    if (alike.length) yield { type: "products", productIds: alike.map(({ id }) => id) };
    return;
  }

  if (product && /담아|담을|살래|살게|입어 ?볼|입혀/.test(text)) {
    const offers = buyOffers(product, page.colorName);
    yield { type: "say", text: member ? "네, 이렇게 도와드릴까요?" : "키랑 몸무게를 알려 주시면 맞는 사이즈로 도와드릴게요." };
    yield { type: "offer", offers };
    return;
  }

  const looksForClothes = !product || wantsOtherClothes(text);
  const isQuestion = !product && isListQuestion(text);
  const nextWish = product ? wishAbout(text, product) : isQuestion ? readWish(text, {}, []) : readWish(text, wish, shown);
  const labels = wishLabels(nextWish);
  // "저한테 맞는 옷 보여 줘"는 조건이 없어도 찾는다. 치수에 맞는 옷만 고르는 일은 findClothes가 한다.
  if (looksForClothes && (labels.length > 0 || isQuestion)) {
    yield { type: "working", text: member ? `${member.name} 님께 맞는 옷만 고르고 있어요` : "옷을 고르고 있어요" };
    await pause(900);
    const found = findClothes(allProducts().filter(({ id }) => id !== product?.id), nextWish, member, memories);
    const conditions = labels.map(({ label }) => label).join(", ") || "치수에 맞는 옷";
    if (found.length === 0) {
      wish = {};
      yield { type: "say", text: `${conditions} 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?` };
      yield { type: "notFound", conditions: labels.map(({ label }) => label) };
      return;
    }
    wish = nextWish;
    shown = found;
    const here = found.find(({ id }) => page.visibleProductIds.includes(id));
    if (here) {
      const fit = member && bestFit(member.body, here, member.preference);
      yield { type: "point", target: { kind: "product", productId: here.id } };
      yield { type: "say", text: `이 옷 어떠세요? ${here.name}, ${won(here.salePrice)}이에요.${colorOf(here, nextWish) !== here.colors[0] ? ` ${colorOf(here, nextWish)!.name} 색도 있어요.` : ""}${fit?.wearable ? ` ${sizeSubject(fit.garment.size)} 맞아요.` : ""}` };
      const offers: ClerkOffer[] = [{ kind: "open", label: "자세히 보기", path: `/products/${here.id}` }];
      if (found.length > 1) offers.push({ kind: "say", label: "다른 옷도 보여 줘" });
      yield { type: "offer", offers };
      return;
    }
    yield { type: "say", text: `${conditions} 조건으로 ${found.length}벌 골라 왔어요.` };
    yield { type: "products", productIds: found.map(({ id }) => id) };
    return;
  }

  if (product) {
    const reply = answerQuestion(text, product, member, member ?? exampleGuest, useWork.getState().questions);
    if (!reply.known) {
      yield { type: "say", text: "상품 정보에 안 적혀 있어요. 판매자님께 여쭤볼까요?" };
      yield { type: "offer", offers: [{ kind: "askSeller", label: "네, 물어봐 주세요", productId: product.id, topic: reply.topic, title: reply.title, question: text }] };
      return;
    }
    if (reply.basis.label.startsWith("치수 계산")) {
      yield { type: "working", text: "사이즈를 재 보고 있어요" };
      await pause(900);
      const wearer = member ?? exampleGuest;
      yield { type: "point", target: { kind: "size", size: bestFit(wearer.body, product, wearer.preference).garment.size } };
    }
    yield { type: "say", text: reply.text, basis: reply.basis };
    if (reply.basis.label.startsWith("치수 계산")) yield { type: "offer", offers: buyOffers(product, page.colorName) };
    return;
  }
  yield { type: "say", text: "어디에 입고 가실지, 얼마까지 생각하시는지 알려 주시면 골라 드릴게요." };
  yield { type: "offer", offers: toOffers(screenQuestions(page.path, kindOn(page.path, null), !!member && personalized)) };
}

/** 껄룩이가 먼저 하는 말. 한 화면에 한 번만 쓴다. */
export function firstWords(product: Product | undefined, colorName?: string): { text: string; offers: ClerkOffer[] } | null {
  const { member } = useShop.getState();
  if (!product) return null;
  if (!member) return { text: "키랑 몸무게만 알려 주시면 맞는 사이즈를 찾아 드릴게요.", offers: buyOffers(product) };
  const fit = bestFit(member.body, product, member.preference);
  if (!fit.known) return null;
  if (!fit.wearable) return { text: `${member.name} 님께는 ${problemOf(fit)}. 비슷한 옷을 찾아 드릴까요?`, offers: buyOffers(product) };
  return { text: `${member.name} 님은 ${sizeSubject(fit.garment.size)} 맞아요. ${[fitReason(fit), sitAdvice(member.body, product, fit.garment, member.preference)].filter(Boolean).join(" ")}`, offers: buyOffers(product, colorName) };
}

/** 두 사이즈를 번갈아 눌러 보는 손님에게 건네는 말 */
export function betweenSizes(product: Product, a: Size, b: Size, colorName?: string): { text: string; offers: ClerkOffer[] } | null {
  const { member } = useShop.getState();
  if (!member) return null;
  const best = bestFit(member.body, product, member.preference);
  const pick = best.wearable && [a, b].find((size) => size === best.garment.size);
  if (!pick) return null;
  return { text: `${a} 사이즈와 ${b} 사이즈 중에 고민되세요? ${member.name} 님은 ${sizeSubject(pick)} 더 잘 맞아요.`, offers: buyOffers(product, colorName) };
}
