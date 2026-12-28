import { api } from "@/api/client";
import type { CartItem } from "@/api/contract";
import { allProducts } from "@/features/catalog/products";
import { guessesLength, measureFit, UNKNOWN_PART } from "@/features/fit/fit-rules";
import { problemOf } from "@/features/fit/fit-words";
import { type Member, slotOf } from "@/features/shell/shop-store";
import type { ClerkEvent } from "./agent-contract";
import { findClothes } from "./find-clothes";
import { type cartQuestions, toOffers } from "./screen-questions";

/* 연습용 껄룩이가 장바구니의 질문에 답하는 규칙. practice-agent.ts와 함께 지운다. 서버의 답은 clerk/src/cart-answers.ts에 있다. */

const nameOf = ({ product, size }: CartItem) => `${product.name} ${size}`;

function sizeAnswer(cart: CartItem[], member: Member): string {
  const lines = cart.filter((line, index) => cart.findIndex((other) => other.product.id === line.product.id && other.size === line.size) === index);
  const fits = lines.map((line) => {
    const garment = line.product.sizes.find(({ size }) => size === line.size);
    return { line, fit: garment ? measureFit(member.body, garment, member.preference) : null };
  });
  const unknown = fits.filter(({ fit }) => !fit?.known);
  const misfits = fits.filter(({ fit }) => fit?.known && !fit.wearable);
  const wearable = fits.filter(({ fit }) => fit?.known && fit.wearable);
  // 같은 옷을 여러 줄 담았으면 가장 덜 줄이는 줄로 본다.
  const hemOf = (line: CartItem) => Math.min(...cart.filter((other) => other.product.id === line.product.id && other.size === line.size).map(({ hemCutCm }) => hemCutCm));
  const long = wearable.filter(({ line, fit }) => fit!.hemCutCm > 0 && hemOf(line) < fit!.tooLongCm);
  const unstated = wearable.filter(({ fit }) => fit!.lines.some(({ text }) => text === UNKNOWN_PART));
  const rest = wearable.length - long.length;
  return [
    ...misfits.map(({ line, fit }) => `${nameOf(line)} 사이즈는 ${problemOf(fit!)}.`),
    ...long.map(({ line, fit }) => `${nameOf(line)} 사이즈는 ${guessesLength(fit!) ? "약 " : ""}${fit!.tooLongCm - hemOf(line)}cm 길어요.`),
    ...unknown.map(({ line }) => `${nameOf(line)} 사이즈는 치수가 없어서 알 수 없어요.`),
    rest === fits.length ? `담은 옷 ${rest}벌 모두 맞아요.` : rest > 0 ? `나머지 ${rest}벌은 맞아요.` : "",
    ...unstated.map(({ line, fit }) => `${nameOf(line)} 사이즈의 ${fit!.lines.filter(({ text }) => text === UNKNOWN_PART).map(({ label }) => label).join("와 ")}는 치수가 없어서 알 수 없어요.`),
  ].filter(Boolean).join(" ");
}

function stockAnswer(cart: CartItem[]): string {
  const groups = Object.values(Object.groupBy(cart, ({ product, size, colorName }) => `${product.id} ${size} ${colorName}`)) as CartItem[][];
  const known = groups.filter(([{ left }]) => left !== null);
  if (known.length === 0) return "담은 옷의 재고를 아직 알 수 없어요.";
  const low = known.filter((group) => group[0].left! <= 3 || group[0].left! < group.reduce((sum, { quantity }) => sum + quantity, 0));
  return [
    ...low.map(([line]) => (line.left === 0 ? `${line.colorName} ${nameOf(line)} 사이즈는 품절됐어요.` : `${line.colorName} ${nameOf(line)} 사이즈는 ${line.left}벌 남았어요.`)),
    low.length === 0 ? "곧 품절되는 옷은 없어요." : "",
    known.length < groups.length ? `${groups.length - known.length}벌은 재고를 아직 알 수 없어요.` : "",
  ].filter(Boolean).join(" ");
}

export async function* answerCart(question: (typeof cartQuestions)[number], member: Member | null): AsyncGenerator<ClerkEvent> {
  yield { type: "working", text: "담은 옷을 보고 있어요" };
  const cart = await api.cart().then(({ items }) => items, () => null);
  if (!cart) { yield { type: "say", text: "장바구니를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요." }; return; }
  if (cart.length === 0) { yield { type: "say", text: "아직 담은 옷이 없어요." }; return; }
  if (question === "곧 품절되는 옷 있어요?") { yield { type: "say", text: stockAnswer(cart) }; return; }
  if (question === "담은 옷 저한테 다 맞아요?") {
    if (member) { yield { type: "say", text: sizeAnswer(cart, member) }; return; }
    yield { type: "say", text: "키랑 몸무게를 알려 주시면 담은 옷이 맞는지 봐 드릴게요." };
    yield { type: "offer", offers: [{ kind: "open", label: "내 치수 알려 주기", path: "/join" }] };
    return;
  }
  const { product: base } = cart.find(({ checked }) => checked) ?? cart[0];
  const found = findClothes(allProducts().filter(({ id }) => !cart.some(({ product }) => product.id === id)), { kind: slotOf(base.kind) === "bottom" ? "top" : "pants" }, member);
  yield { type: "say", text: found.length > 0 ? `${base.name}에 어울리는 옷을 골라 왔어요.` : `${base.name}에 어울리는 옷을 못 찾았어요.` };
  if (found.length > 0) yield { type: "products", productIds: found.map(({ id }) => id) };
  else yield { type: "offer", offers: toOffers(["싼 옷부터 보여 줘"]) };
}
