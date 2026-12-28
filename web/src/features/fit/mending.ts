import type { Product } from "@/features/catalog/catalog-types";
import type { Choice } from "@/features/shell/shop-store";
import { MAX_HEM_CUT_CM } from "./fit-rules";

const pantsHem = /바지 기장 줄임 ([\d.]+)cm/;

/** 비교 화면이 보낸 "허리 줄임 2.4cm, 바지 기장 줄임 3cm"를 나눈다. 바지의 밑단은 장바구니와 주문이 이미 받는 hemCutCm으로 옮겨서 두 번 줄이지 않게 하고, 나머지만 mend로 남긴다. */
export function splitMend(text: string, kind: Product["kind"]): Pick<Choice, "hemCutCm" | "mend"> {
  const hem = kind === "pants" ? text.match(pantsHem) : null;
  const rest = text.split(", ").filter((part) => part && !(hem && pantsHem.test(part))).join(", ");
  return { hemCutCm: hem ? Math.min(MAX_HEM_CUT_CM, Math.round(Number(hem[1]))) : 0, ...(rest && { mend: rest }) };
}

/** 화면에 적을 고친 곳. 밑단까지 모두 적는다. */
export const mendText = ({ mend, hemCutCm }: Choice) => [mend, hemCutCm > 0 && `바지 기장 줄임 ${hemCutCm}cm`].filter(Boolean).join(", ");
