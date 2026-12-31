import type { Basis } from "../contract.js";
import type { BodyPart, BodyProfile, Garment, SizePart } from "../garment.js";
import { bestOf, blockerOf, fitSizes, mainPart, MAX_HEM_CUT_CM, rivalOf, WAIST_LOW_CM, type RoomPart, type SizeFit } from "./room.js";

export type SizeAnswer = { text: string; basis?: Basis; /** 맞는 사이즈. 없거나 모르면 null */ size: string | null; /** 입어 볼 때 줄여서 보여 줄 길이 */ hemCutCm: number; /** 애매해서 함께 권하는 사이즈 */ second?: { size: string; hemCutCm: number } };

export const partNames: Record<RoomPart, string> = { waist: "허리", hip: "엉덩이", chest: "가슴", shoulder: "어깨" };
const flatOf: Partial<Record<RoomPart, SizePart>> = { waist: "waistFlatCm", hip: "hipFlatCm", chest: "chestFlatCm" };
/* 모두 받침이 없어 뒤에 "와", "는"을 그대로 붙인다. */
const bodyNames = { waist: ["waistGirthCm", "허리둘레"], hip: ["hipGirthCm", "엉덩이둘레"], chest: ["chestGirthCm", "가슴둘레"], length: ["inseamCm", "다리 길이"] } satisfies Record<string, [BodyPart, string]>;

/* 사이즈는 읽는 소리로 조사를 고른다. 영문은 엘, 엠, 엔, 알만, 숫자는 이, 사, 오, 구를 뺀 나머지가 받침이 있다. */
function hasFinal(word: string): boolean {
  const last = word.match(/[0-9a-z가-힣](?=[^0-9a-z가-힣]*$)/i)?.[0] ?? "";
  return /[가-힣]/.test(last) ? (last.charCodeAt(0) - 0xac00) % 28 > 0 : /[013678lmnr]/i.test(last);
}
export const subject = (word: string) => word + (hasFinal(word) ? "이" : "가");
export const topic = (word: string) => word + (hasFinal(word) ? "은" : "는");
export const object = (word: string) => word + (hasFinal(word) ? "을" : "를");
/** "보통"이라고, "면 100%"라고. %는 퍼센트로 읽어 받침이 없다. */
export const quoted = (words: string) => `'${words}'${hasFinal(words) && !words.endsWith("%") ? "이라고" : "라고"}`;
const and = (word: string) => word + (hasFinal(word) ? "과" : "와");

/** "M(30)"을 손님은 M이라고 부른다. */
const plainSize = (size: string) => size.replace(/\(.*$/, "").trim().toUpperCase();
/** 여성 사이즈 "WM"도 M이라고 부른다. M이 따로 있으면 M이 먼저다. */
const withoutW = (size: string) => plainSize(size).replace(/^W(?=[0-9X]*[SML]$)/, "");
export const findSize = (garment: Garment, asked = "") =>
  asked.trim() ? garment.sizes.find((row) => row.size.toUpperCase() === asked.trim().toUpperCase()) ?? garment.sizes.find((row) => plainSize(row.size) === plainSize(asked)) ?? garment.sizes.find((row) => withoutW(row.size) === plainSize(asked)) : undefined;

const roomOf = (fit: SizeFit, part: RoomPart) => fit.rooms.find((room) => room.part === part)!.cm;
/** 허리는 화면처럼, 조금 작아도 맞는 옷이면 "작아요" 대신 "딱 맞아요"라고 한다. */
function amount(part: RoomPart, cm: number, form: "고" | "아요"): string {
  if (cm === 0 || (part === "waist" && cm < 0 && cm >= WAIST_LOW_CM)) return `딱 맞${form}`;
  return cm > 0 ? `${cm}cm 남${form}` : `${-cm}cm 작${form}`;
}

/** 옷의 치수가 짐작하거나 어림잡은 값이면 그렇다고 말한다. */
export function measureNote(garment: Garment, part: RoomPart, sizes: string[]): string[] {
  const rows = garment.sizes.filter((row) => sizes.includes(row.size));
  if (rows.some((row) => row.guessed?.includes(flatOf[part]!))) return [`${partNames[part]} 치수는 단면인지 둘레인지 적혀 있지 않아서 짐작했어요.`];
  return rows.some((row) => row.estimated?.includes(flatOf[part]!)) ? [`${partNames[part]} 치수는 판매자가 어림잡은 값이에요.`] : [];
}

/** 고무줄 허리는 적힌 치수보다 늘어나므로, 작다고만 하면 입을 수 있는 옷을 못 입는다고 알게 된다. */
export function bandNote({ facts: { waistBanding } }: Garment, part: RoomPart, shown: SizeFit[]): string[] {
  return waistBanding && !waistBanding.startsWith("없음") && part === "waist" && shown.some((fit) => roomOf(fit, part) < WAIST_LOW_CM) ? ["허리가 고무줄이라 늘어나지만, 얼마나 늘어나는지는 적혀 있지 않아요."] : [];
}

/** 손님의 치수를 직접 재지 않았으면 그렇다고 말한다. */
export function guessNote(profile: BodyProfile, used: (keyof typeof bodyNames)[]): string[] {
  const guessed = used.map((key) => bodyNames[key]).filter(([part]) => !profile.measuredParts.includes(part as BodyPart)).map(([, name]) => name);
  return guessed.length > 0 ? [`${guessed.join("와 ")}는 짐작한 치수라 조금 다를 수 있어요.`] : [];
}

/** 이 사이즈를 못 입는 까닭. 옷이 몸보다 커도 여유가 모자라면 못 입으므로, 그때는 "남아요"라고 하지 않는다. */
export function problemOf(body: BodyProfile["body"], garment: Garment, fit: SizeFit): { part: "waist" | "hip" | "chest"; problem: string; isPlain: boolean } | null {
  const part = blockerOf(body, garment.sizes.find((row) => row.size === fit.size)!, garment.kind);
  if (!part) return null;
  const cm = roomOf(fit, part);
  const problem =
    cm < 0 ? `${subject(partNames[part])} ${-cm}cm 작아요`
    : part === "waist" ? `허리가 ${cm}cm 남아요`
    : (garment.kind === "outer" ? "겹쳐 입기에는 " : "") + (cm === 0 ? `${partNames[part]}에 여유가 없어요` : `${partNames[part]} 여유가 ${cm}cm뿐이에요`);
  return { part, problem, isPlain: part === mainPart(garment.kind) && (cm < 0 || part === "waist") };
}

export function sizeAnswer(profile: BodyProfile, garment: Garment, asked?: string): SizeAnswer {
  const fits = fitSizes(profile.body, garment, profile.preference);
  const best = bestOf(fits);
  if (!best) return { text: "이 옷은 치수가 적혀 있지 않아서 맞는 사이즈를 알 수 없어요.", size: null, hemCutCm: 0 };

  const main = mainPart(garment.kind);
  const basisOf = (part: RoomPart, shown: SizeFit[]): Basis => ({ label: `${partNames[part]} 여유`, value: shown.map((fit) => `${fit.size} ${roomOf(fit, part)}cm`).join(", ") });
  const rowsOf = (part: RoomPart, shown: SizeFit[]) => measureNote(garment, part, shown.map((fit) => fit.size));
  const problem = (fit: SizeFit) => problemOf(profile.body, garment, fit);

  const blocked = problem(best);
  if (blocked) {
    const { part, problem } = blocked;
    const text = [`맞는 사이즈가 없어요. 가장 가까운 ${best.size}도 ${problem}.`, ...bandNote(garment, part, [best]), ...rowsOf(part, [best]), ...guessNote(profile, [part])].join(" ");
    return { text, basis: basisOf(part, [best]), size: null, hemCutCm: 0 };
  }

  const said: string[] = [];
  const rival = rivalOf(fits, best);
  /** 권하는 사이즈. 애매하면 둘이고, 사이즈표의 순서를 따른다. */
  const picks = rival ? fits.filter((fit) => fit === best || fit === rival) : [best];
  const difference = picks.map((fit, at) => `${topic(fit.size)} ${at === 0 ? `${subject(partNames[main])} ` : ""}${amount(main, roomOf(fit, main), at === 0 ? "고" : "아요")}`).join(", ") + ".";
  let shown: SizeFit[];
  /** 물어본 사이즈를 못 입게 하는 부위. 근거에 허리나 가슴 대신 이 부위를 보여 준다. */
  let blockedPart: RoomPart = main;
  /** 문장에서 말한 부위. 짐작한 치수면 그렇다고 덧붙인다. */
  const named = new Set<"waist" | "hip" | "chest">([main]);
  const wanted = asked?.trim();
  const onSale = findSize(garment, wanted)?.size;
  if (onSale !== undefined && !picks.some((fit) => fit.size === onSale)) {
    const other = fits.find((fit) => fit.size === onSale);
    shown = other ? [other] : [];
    const blocking = other && problem(other);
    if (blocking) { blockedPart = blocking.part; named.add(blocking.part); }
    said.push(blocking ? `${topic(onSale)} ${blocking.problem}.` : other ? `${topic(onSale)} ${subject(partNames[main])} ${amount(main, roomOf(other, main), "아요")}.` : `${topic(onSale)} ${partNames[main]} 치수가 적혀 있지 않아요.`);
    said.push(rival ? `손님에게는 ${and(picks[0]!.size)} ${subject(picks[1]!.size)} 맞아요. ${difference}` : `손님에게는 ${subject(best.size)} 맞아요.`);
  } else {
    const at = fits.indexOf(best);
    const next = fits[at + 1] ?? fits[at - 1];
    shown = rival ? picks : next ? [best, next] : [best];
    if (wanted && onSale === undefined) said.push(`이 옷에는 ${wanted} 사이즈가 없어요.`);
    said.push(rival ? `${and(picks[0]!.size)} ${picks[1]!.size} 둘 다 맞아요.` : `${subject(best.size)} 맞아요.`);
    const own = `${subject(partNames[main])} ${amount(main, roomOf(best, main), next ? "고" : "아요")}`;
    // 바로 앞에서 말한 부위(허리, 가슴)가 문제면 줄여 말하고, 다른 부위가 문제면 어디가 왜 안 맞는지 말한다.
    const blocking = next && problem(next);
    if (!rival && blocking && !blocking.isPlain) named.add(blocking.part);
    said.push(rival ? difference : next ? `${own}, ${topic(next.size)} ${blocking && !blocking.isPlain ? blocking.problem : amount(main, roomOf(next, main), "아요")}.` : `${own}.`);
  }

  said.push(...bandNote(garment, main, shown));

  const lengths = picks.map((fit) => {
    const about = fit.lengthIsEstimate ? "약 " : "";
    return fit.tooLongCm > MAX_HEM_CUT_CM ? `길이는 ${about}${fit.tooLongCm}cm 길어서 ${MAX_HEM_CUT_CM}cm를 줄여도 조금 길어요.`
      : fit.hemCutCm > 0 ? `길이는 ${about}${fit.hemCutCm}cm 줄이면 돼요.`
      : null;
  });
  const isSame = lengths.every((length) => length === lengths[0]);
  said.push(...(isSame ? lengths.slice(0, 1) : lengths.map((length, at) => length && `${picks[at]!.size} ${length}`)).filter((length) => length !== null));

  const isMissing = (part: SizeFit["missing"][number]) => picks.some((fit) => fit.missing.includes(part));
  const unstated = [isMissing("hip") && "엉덩이", isMissing("length") && "길이"].filter(Boolean);
  if (unstated.length > 0) said.push(`${unstated.join("와 ")} 치수는 적혀 있지 않아요.`);
  said.push(...[...named].flatMap((part) => rowsOf(part, shown)), ...guessNote(profile, [...named, ...(lengths.some(Boolean) ? ["length" as const] : [])]));

  // 어림한 안쪽 길이로는 줄인 모습을 보여 주지 않는다.
  const pickOf = (fit: SizeFit) => ({ size: fit.size, hemCutCm: fit.lengthIsEstimate ? 0 : fit.hemCutCm });
  return {
    text: said.join(" "),
    basis: shown.length > 0 ? basisOf(blockedPart, shown) : undefined,
    ...pickOf(best),
    ...(rival ? { second: pickOf(rival) } : {}),
  };
}
