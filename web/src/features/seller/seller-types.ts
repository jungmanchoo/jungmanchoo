import type { CartLine } from "@/features/shell/shop-store";
import type { ReturnReason, ReturnView } from "@/api/contract";
import type { GarmentKind, Product, ProductColor, Size } from "@/features/catalog/catalog-types";

export type DraftRow = { size: Size; values: Record<string, string>; stock: string[] };
/** 판매자가 고치고 있는 상품. 칸에 적은 글자를 그대로 두려고 숫자도 글자로 가진다. */
export type Draft = {
  id: string;
  /** 서버에 이미 올린 옷을 고치는 중이면 그 옷의 번호 */
  savedId?: string;
  /** 고치기 시작할 때 서버에 있던 재고 */
  savedStock?: { size: string; colorName: string; left: number | null }[];
  name: string;
  kind: GarmentKind;
  /** 누가 입는 옷인지. 아직 고르지 않았으면 비어 있다. */
  gender?: NonNullable<Product["gender"]>;
  wide?: boolean;
  detail: Product["detail"];
  price: string;
  fabric: string;
  note: string;
  colors: ProductColor[];
  /** 판매자가 치수를 모른다고 답한 사이즈. 재고만 받는다. */
  unknownSizes?: Size[];
  /** 운영자가 고쳐 달라고 적은 말 */
  requestNote?: string;
  /** 자료를 읽지 않고 판매자가 직접 적은 옷인지 */
  isWritten?: boolean;
  /** 서버에 이미 있는 사진. 고쳐서 보낼 때 그대로 돌려준다. */
  imageUrls?: string[];
  rows: DraftRow[];
  /** 판매자가 "이 값이 맞아요"라고 답한 칸. 예: "L.waist" */
  confirmed: string[];
};

export type ListingStatus = "review" | "fix" | "selling";
export type Listing = {
  id: string;
  shopName: string;
  draft: Draft;
  product: Product;
  status: ListingStatus;
  /** 운영자가 먼저 봐야 하는 이유. 없으면 문제를 찾지 못한 상품 */
  risk: string | null;
  /** 운영자가 다른 화면을 찾지 않고 정하도록 나란히 보여 줄 두 가지 */
  evidence?: Evidence;
};
export type Evidence = { left: EvidenceSide; right: EvidenceSide };
export type EvidenceSide = { label: string; value: string; hasPicture?: boolean };

export type ReturnRequest = {
  id: string;
  line: Pick<CartLine, "id" | "productId" | "size" | "colorName" | "quantity">;
  buyerName: string;
  /** 전에 신청해 브라우저에 남은 반품과 예시에는 없다. */
  reason?: ReturnReason;
  /** 안 맞은 곳. 고르지 않았거나 다른 까닭이면 null */
  misfit: string | null;
  /** 떼껄룩에서 입어 봤을 때 그곳의 결과. 예: "4cm 김" */
  triedFit: string | null;
  status: ReturnView["status"];
  question: string;
  answer: string;
  refusal?: string;
  dispute?: string;
  settledAt?: string;
};

export const reasonOf = ({ reason, misfit }: ReturnRequest): ReturnReason => reason ?? (misfit ? "misfit" : "changed");

export type ShopDocument = "business" | "account" | "address";
export type Shop = { name: string; documents: ShopDocument[]; status: "review" | "approved" };

export type BatchAsk = "size" | "fabric" | "photos" | "price";
export type BatchItem = { draft: Draft; ask: BatchAsk | null; answer: string | null };
