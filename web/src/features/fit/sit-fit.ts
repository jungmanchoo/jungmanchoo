import type { Garment, Product } from "@/features/catalog/catalog-types";
import type { Body, FitPreference } from "./body";
import { measureFit } from "./fit-rules";
import { subject } from "./fit-words";

/* 서 있을 때 맞는 하의가 앉으면 어떤지 알려 준다. 추천 사이즈는 바꾸지 않고, 차이만 말한다. */

/**
 * 앉으면 커지는 몸 둘레(cm). 한국 여성을 잰 연구의 평균이라 사람마다 다르고, 남성에게도 같은 값을 쓴다.
 * 3D 화면의 앉기(public/fitting/webcam_tryon.html의 SIT)와 같은 숫자다. 두 곳이 달라지면 web/test/sit-fit.test.mjs가 실패한다.
 */
export const SIT_GROWS_CM = { waist: 1.65, hip: 4.62 };
/** 앉았을 때 이보다 모자라면 "조일 수 있다", 이만큼 남지 않으면 "딱 맞는다"고 한다. 3D 화면의 기준과 같다. */
const TIGHT_CM = -0.5;
const SNUG_CM = 1;

type Seat = { part: "허리" | "엉덩이"; /** 앉았을 때 남는 둘레(cm). 모자라면 음수 */ room: number };

/** 앉았을 때 허리와 엉덩이에 남는 둘레. 하의가 아니거나 허리와 엉덩이 가운데 모르는 치수가 있으면 null. 모르는 곳이 조일 수도 있어서 말하지 않는다. */
function seatsOf(body: Body, garment: Garment): [Seat, Seat] | null {
  if (garment.kind !== "pants" && garment.kind !== "skirt") return null;
  if (garment.waistFlatCm === null || garment.hipFlatCm === null) return null;
  const waist: Seat = { part: "허리", room: garment.waistFlatCm * 2 - body.waistGirthCm - SIT_GROWS_CM.waist };
  const hip: Seat = { part: "엉덩이", room: garment.hipFlatCm * 2 - body.hipGirthCm - SIT_GROWS_CM.hip };
  return [waist, hip];
}

/** 앉았을 때 가장 덜 남는 곳. 말할 수 없는 옷이면 null */
export function tightestSeat(body: Body, garment: Garment): Seat | null {
  const seats = seatsOf(body, garment);
  return seats && (seats[1].room < seats[0].room ? seats[1] : seats[0]);
}

/** 겉감의 글만 남긴다. 안감이나 주머니의 천은 늘어나도 옷이 늘어나지 않는다. 3D 화면(public/fitting/stretch.js)과 같은 규칙이다. */
const outerOf = (text: string) => (text.split("겉감")[1] ?? text).split(/안감|배색|주머니|벨트|충전재/)[0];

/** 천이 늘어난다고 상품에 적혀 있는지. 얼마나 늘어나는지는 모르므로 계산에 넣지 않고 말로만 알린다. */
function stretches({ name, fabric, note }: Product): boolean {
  const text = `${name} ${fabric} ${note}`;
  if (/(?<!비\s*)신축성\s*[:은이]?\s*(?:약간\s*)?(?:있|좋|많)(?!지)/.test(text)) return true;
  if (/비\s*신축|신축성[^,.]{0,8}(?:없|낮|않|안 좋|적|나쁨|부족)/.test(text)) return false;
  return [name, fabric, note].some((part) => /스판|폴리우레탄|엘라스탄/.test(outerOf(part)));
}

/** 허리가 고무줄인지. 허리만 늘어나고 엉덩이는 그대로다. 밑단이나 발목의 고무줄은 세지 않는다. */
const hasElasticWaist = ({ name, note }: Product) => /(?<!(?:밑단|발목)\s*)(?:[밴벤]딩|고무줄)(?!\s*[은이]?\s*없)/.test(`${name} ${note}`);

/** 예: "앉으면 엉덩이가 2cm쯤 모자라서 조일 수 있어요. 오래 앉는 날에는 L도 비교해 보세요." 말할 수 없으면 null */
export function sitAdvice(body: Body, product: Product, garment: Garment, preference: FitPreference): string | null {
  const seat = tightestSeat(body, garment);
  if (!seat || !measureFit(body, garment, preference).wearable) return null;
  const about = garment.estimated.some((part) => part === "waistFlatCm" || part === "hipFlatCm") ? "추정한 치수로는 " : "";
  if (seat.room >= SNUG_CM) return `${about}앉아도 허리와 엉덩이가 조이지 않아요.`;
  const tight = (seatsOf(body, garment) ?? []).filter(({ room }) => room < TIGHT_CM);
  const short = tight.map(({ part, room }) => `${subject(part)} ${Math.max(1, Math.round(-room))}cm쯤`).join(", ");
  const eased = stretches(product) ? " 늘어나는 소재라 덜할 수 있어요."
    : tight.every(({ part }) => part === "허리") && hasElasticWaist(product) ? " 허리가 고무줄이라 덜할 수 있어요." : "";
  const first = tight.length === 0 ? `${about}앉으면 ${subject(seat.part)} 딱 맞아요.` : `${about}앉으면 ${short} 모자라서 조일 수 있어요.${eased}`;
  // 서 있을 때도 맞고, 앉으면 지금 사이즈보다 더 남는 옷 가운데 가장 작은 것만 권한다.
  const larger = product.sizes
    .filter((other) => other.size !== garment.size && measureFit(body, other, preference).wearable)
    .map((other) => ({ size: other.size, room: tightestSeat(body, other)?.room ?? -Infinity }))
    .filter(({ room }) => room >= TIGHT_CM && room > seat.room)
    .sort((a, b) => a.room - b.room)[0];
  return larger ? `${first} 오래 앉는 날에는 ${larger.size}도 비교해 보세요.` : first;
}
