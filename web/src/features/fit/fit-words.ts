import type { Size } from "@/features/catalog/catalog-types";
import { guessesLength, MAX_HEM_CUT_CM, UNKNOWN_FIT, UNKNOWN_PART, type FitLine, type SizeFit } from "./fit-rules";

/* 핏 결과를 손님과 판매자가 읽는 문장으로 바꾼다. 결과 낱말은 fit-rules.ts에서 온다. */

type Forms = { and: string; end: string; quote: string };
const endings: [string, Forms][] = [
  ["맞음", { and: "맞고", end: "맞아요", quote: "맞는다고" }],
  ["작음", { and: "작고", end: "작아요", quote: "작다고" }],
  ["큼", { and: "크고", end: "커요", quote: "크다고" }],
  ["넉넉함", { and: "넉넉하고", end: "넉넉해요", quote: "넉넉하다고" }],
  // 이름을 바꾸기 전에 저장된 반품에 남아 있을 수 있다.
  ["오버핏", { and: "오버핏이고", end: "오버핏이에요", quote: "오버핏이라고" }],
  ["여유 있음", { and: "여유 있고", end: "여유 있어요", quote: "여유 있다고" }],
  ["좁음", { and: "좁고", end: "좁아요", quote: "좁다고" }],
  ["내려옴", { and: "내려오고", end: "내려와요", quote: "내려온다고" }],
  ["김", { and: "길고", end: "길어요", quote: "길다고" }],
  ["보임", { and: "보이고", end: "보여요", quote: "보인다고" }],
  ["덮음", { and: "덮고", end: "덮어요", quote: "덮는다고" }],
  ["까지", { and: "까지 오고", end: "까지 와요", quote: "까지 온다고" }],
  ["무릎 위", { and: "무릎 위까지 오고", end: "무릎 위까지 와요", quote: "무릎 위까지 온다고" }],
];
export function say(text: string, form: keyof Forms): string {
  const found = endings.find(([ending]) => text.endsWith(ending));
  return found ? text.slice(0, -found[0].length) + found[1][form] : text;
}

const hasFinal = (word: string) => (word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0;
export const subject = (word: string) => word + (hasFinal(word) ? "이" : "가");
export const topic = (word: string) => word + (hasFinal(word) ? "은" : "는");
/** 스판이에요, 폴리에스터예요, 면 100%예요 */
export const statement = (word: string) => word + (hasFinal(word) ? "이에요" : "예요");
const together = (word: string) => word + (hasFinal(word) ? "과" : "와");
/** 엠이, 에스가, 엘이, 구십오가, 프리가 */
export const sizeSubject = (size: Size) => size + (/[LMN013678]\)?$/.test(size) ? "이" : "가");

function lengthWords(fit: SizeFit, line: FitLine): string {
  if (guessesLength(fit)) return `길이는 ${fit.hemCutCm > 0 ? `약 ${fit.tooLongCm}cm 길어요` : say(line.text, "end")}. 추정한 치수라서, 줄이려면 먼저 입어 보세요`;
  if (fit.tooLongCm > MAX_HEM_CUT_CM) return `길이는 ${fit.tooLongCm}cm 길어서 ${MAX_HEM_CUT_CM}cm를 줄여도 조금 길어요`;
  if (fit.hemCutCm > 0) return `길이는 ${fit.tooLongCm}cm 길어서 줄이면 돼요`;
  return `${line.text === "딱 맞음" ? "길이도" : "길이는"} ${say(line.text, "end")}`;
}

/** 예: "허리와 엉덩이가 딱 맞고, 길이는 4cm 길어서 줄이면 돼요." 길이를 모르면 "허리와 엉덩이가 딱 맞아요. 길이는 치수가 없어서 알 수 없어요." */
export function fitReason(fit: SizeFit): string {
  const [first, second, length] = fit.lines;
  const unknown = [second, length].filter(({ text }) => text === UNKNOWN_PART).map(({ label }) => label);
  const form = unknown.includes(length.label) ? "end" : "and";
  const upper = first.text === second.text
    ? `${together(first.label)} ${subject(second.label)} ${say(first.text, form)}`
    : unknown.includes(second.label) ? `${topic(first.label)} ${say(first.text, form)}`
    : `${topic(first.label)} ${say(first.text, "and")}, ${topic(second.label)} ${say(second.text, form)}`;
  const known = form === "end" ? `${upper}.` : `${upper}, ${lengthWords(fit, length)}.`;
  return unknown.length > 0 ? `${known} ${topic(unknown.join("와 "))} 치수가 없어서 알 수 없어요.` : known;
}

/** 못 입는 이유 한 마디. 예: "허리가 커요" */
export function problemOf(fit: SizeFit): string {
  const line = fit.lines.find((item) => item.text === "작음" || item.text === "큼");
  return line ? `${subject(line.label)} ${say(line.text, "end")}` : "";
}

/** 사이즈 단추에 함께 적는 말 */
export function sizeVerdict(fit: SizeFit, best: SizeFit): string {
  if (!fit.known) return UNKNOWN_FIT;
  if (!fit.wearable) return problemOf(fit);
  if (fit.garment.size === best.garment.size) return "맞아요";
  const knowsHip = [fit, best].every(({ garment }) => "hipFlatCm" in garment && garment.hipFlatCm !== null);
  const widthOf = ({ garment }: SizeFit) => ("chestFlatCm" in garment ? garment.chestFlatCm : knowsHip ? garment.hipFlatCm : garment.waistFlatCm) ?? 0;
  return widthOf(fit) > widthOf(best) ? "더 넉넉해요" : "더 붙어요";
}
