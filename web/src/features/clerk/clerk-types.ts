import type { GarmentKind, Product } from "@/features/catalog/catalog-types";

/** 판매자에게 전한 질문. 뜻이 같은 질문을 한 묶음으로 센다. */
export type QuestionGroup = {
  id: string;
  productId: string;
  topic: string;
  title: string;
  /** 손님들이 실제로 쓴 말 */
  phrases: string[];
  count: number;
  /** 이 브라우저의 손님도 물었으면 true */
  isMine: boolean;
  answer: string;
};

/** 손님의 말에서 알아들은 조건 */
export type Wish = {
  kind?: GarmentKind;
  detail?: { label: string; value: Product["detail"] };
  maxPrice?: number;
  color?: string;
  mood?: { label: string; style: "neat" | "easy" };
};
