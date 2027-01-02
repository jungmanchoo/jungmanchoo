import type { GarmentKind, Product, ProductColor, Size } from "@/features/catalog/catalog-types";
import type { BasicInfo, Body, FitPreference } from "@/features/fit/body";

/* 화면과 쇼핑몰 서버가 주고받는 값. 팀의 "개발 약속"을 따른다: REST, 돈은 원 단위 정수, 시간은 UTC, 목록은 { items, nextCursor, total }, 오류는 { code, message, details }. */

export type ApiErrorBody = { code: string; message: string; details?: unknown };
export type Page<T> = { items: T[]; nextCursor: string | null; total: number };

export type ProductSort = "popular" | "fitting" | "sold" | "review" | "star" | "new" | "cheap" | "expensive" | "sale";
/** 상품 색을 손님이 찾기 쉽게 묶은 이름 */
export type ColorFamily = "black" | "gray" | "white" | "beige" | "brown" | "red" | "pink" | "khaki" | "blue" | "navy" | "yellow" | "green" | "purple";
/** GET /products */
export type ProductQuery = {
  q?: string;
  kind?: GarmentKind;
  /** female과 male에는 unisex와 성별을 모르는 옷도 나온다. */
  gender?: "female" | "male" | "unisex";
  brand?: string[];
  minPrice?: number;
  maxPrice?: number;
  /** 여러 색을 고르면 그중 하나라도 있는 옷 */
  color?: ColorFamily[];
  onSale?: boolean;
  /** 로그인한 손님의 몸에 맞는 옷만, 또는 맞는 옷 먼저 */
  fit?: "only" | "first";
  sort?: ProductSort;
  /** 이 옷과 비슷한 옷 */
  similarTo?: string;
  /** 또래가 이 옷과 함께 많이 산 옷 */
  boughtWith?: string;
  limit?: number;
  cursor?: string;
};

/** left가 null이면 재고를 아직 모르는 옷 */
export type Stock = { size: Size; colorName: string; left: number | null };
/** GET /products/:id */
export type ProductDetail = {
  product: Product;
  stock: Stock[];
  /** 지금 보는 사람. 서버가 아직 세지 않으면 null */
  viewerCount: number | null;
  /** 비슷한 몸 total명 가운데 count명이 size를 샀다. */
  similarBodies: { total: number; size: Size; count: number } | null;
};
export type ModelFiles = {
  /** 옷을 입힌 체형의 GLB. 옷 파일과 같은 자리를 기준으로 만들어서 그대로 겹친다. 옷 파일에 몸이 함께 들어 있으면 null */
  bodyUrl: string | null;
  garmentUrl: string;
  /** 압력 값(.bin). 화면은 아직 쓰지 않는다. */
  pressureUrl: string | null;
};
/** GET /products/:id/model?size=&colorName=. 손님과 비슷한 체형에 입힌 3D. docs/api.md 12번. */
export type ProductModel = {
  status: "making" | "ready" | "failed";
  reason: string | null;
  presetId: string;
  /** 옷을 입힌 체형의 치수. 손님의 치수가 아니라서 핏을 계산할 때 쓰지 않는다. */
  presetBody: Body;
  /** ready가 아니면 null */
  files: ModelFiles | null;
};
/** GET /me/body/model. 손님과 비슷한 체형의 몸과 기본옷이 든 3D. */
export type BodyModel = {
  presetId: string;
  presetBody: Body;
  bodyUrl: string;
};
/** GET /products/suggestions?q= */
export type Suggestions = { brands: string[]; names: string[] };

/** GET /cart */
export type CartItem = {
  id: string;
  product: Product;
  size: Size;
  colorName: string;
  hemCutCm: number;
  quantity: number;
  checked: boolean;
  left: number | null;
};
export type NewCartItem = { productId: string; size: Size; colorName: string; hemCutCm: number };
export type CartItemChange = Partial<Pick<CartItem, "quantity" | "checked" | "hemCutCm">>;

/** GET /repair-shops. extra는 더 내는 돈. 후기가 없으면 starAverage는 null */
export type RepairShop = { id: string; name: string; starAverage: number | null; reviewCount: number; days: number; extra: number };
/** GET /repair-shops/:id/reviews의 답은 Page<RepairReview>. 최근 것부터, name은 첫 글자만 남긴 이름 */
export type RepairReview = { id: string; name: string; stars: number; text: string; mine: boolean; createdAt: string };
/** POST /repair-reviews. 답은 RepairReview. 밑단을 줄인 주문 하나에 한 번만 쓴다. */
export type NewRepairReview = { orderId: string; stars: number; text: string };
/** over는 이 금액부터 쓸 수 있다는 뜻, usable은 지금 주문에 쓸 수 있는지. brand가 있으면 그 가게의 옷에만 쓴다. */
export type Coupon = { id: string; name: string; brand: string | null; minus: number; over: number; usable: boolean; state: "claimable" | "available" | "used" };
/** 수선할 옷이 없으면 repairShopId는 null */
export type QuoteRequest = { couponId: string | null; repairShopId: string | null };
/** POST /orders/quote. 화면이 아니라 서버가 계산한 금액 */
export type Quote = { items: CartItem[]; goods: number; hems: number; discount: number; shipping: number; total: number; coupons: Coupon[] };

export type Receiver = { name: string; phone: string; address: string; addressDetail: string; memo: string };
export type PayWay = "card" | "bank" | "easy";
/** POST /orders. Idempotency-Key 머리글이 같으면 한 번만 주문한다. */
export type OrderRequest = QuoteRequest & { receiver: Receiver; payWay: PayWay; /** 손님이 화면에서 본 금액. 그사이 바뀌었으면 주문하지 않는다. */ expectedTotal: number };
export type OrderItem = { id: string; productId: string; name: string; color: ProductColor; size: Size; hemCutCm: number; quantity: number; price: number; product: Product; reviewed: boolean };
/** 두 가게의 옷을 함께 사면 가게마다 따로 보낸다. */
export type Shipment = { id: string; brand: string; itemIds: string[]; status: "paid" | "preparing" | "shipped" | "delivered"; carrier: string | null; trackingNumber: string | null; /** 판매자가 보내지 못해 이 배송만 취소한 때와 까닭. 손님이 취소한 때는 주문의 canceledAt */ canceledAt: string | null; cancelReason: string | null };
/** GET /orders, GET /orders/:id. 손님에게는 id 대신 orderNumber를 보여 준다. */
export type OrderView = { id: string; orderNumber: string; orderedAt: string; canceledAt: string | null; items: OrderItem[]; shipments: Shipment[]; receiver: Receiver | null; goods: number; hems: number; discount: number; shipping: number; total: number; payWay: PayWay; /** 밑단을 줄인 옷이 없으면 null */ repairShop: { id: string; name: string; canReview: boolean } | null };

/** 줄자로 재서 고칠 수 있는 치수. 키는 손님이 늘 직접 적는다. */
export type BodyPart = Exclude<keyof Body, "heightCm">;
/** PUT /me/body. 치수를 처음 넣을 때와 고칠 때 모두 전부 보내고, 답은 BodyProfile */
export type BodyProfileInput = {
  /** 손님이 적은 값 */
  info: BasicInfo;
  /** 핏을 계산할 때 쓰는 몸 치수(cm) */
  body: Body;
  /** 손님이 직접 재거나 고친 치수. 여기 없는 치수는 키와 몸무게로 짐작한 값이다. */
  measuredParts: BodyPart[];
  preference: FitPreference;
};
export type BodyProfile = BodyProfileInput & {
  /** body의 값이 사진으로 잰 값인 부위 */
  photoParts: BodyPart[];
  /** 사진으로만 구한 값. 지금은 thighGirthCm이 늘 null이다. */
  photoOnly: {
    armLengthCm: number | null;
    thighGirthCm: number | null;
    outline: { levels: number[]; frontWidthCm: number[]; sideDepthCm: number[] } | null;
    /** 앞모습에서 잰 좌우 평균 너비. 옷 두께가 들어 있다. 재지 못한 부위는 null */
    limbWidths: { upperArmCm: number | null; forearmCm: number | null; wristCm: number | null; thighCm: number | null; calfCm: number | null } | null;
  };
  updatedAt: string;
};
/** 사이즈가 안 맞음, 마음이 바뀜, 불량, 다른 옷이 옴 */
export type ReturnReason = "misfit" | "changed" | "defect" | "wrong";
/** POST /returns. 교환은 없다. 반품하고 다시 주문한다. */
export type NewReturn = {
  orderItemId: string;
  quantity: number;
  reason: ReturnReason;
  /** 안 맞은 곳. reason이 misfit일 때만 */
  misfit: string | null;
  /** 떼껄룩에서 입어 봤을 때 그곳의 결과. 예: "4cm 김" */
  triedFit: string | null;
};
/** GET /returns의 답은 Page<ReturnView>. 판매자의 질문에는 PATCH /returns/:id로 답하고, DELETE로 신청을 취소한다. */
export type ReturnView = Omit<NewReturn, "orderItemId"> & {
  id: string;
  item: OrderItem;
  buyerName: string;
  /** disputed는 거절당한 손님이 부탁해서 운영자가 볼 차례 */
  status: "asked" | "question" | "accepted" | "refused" | "disputed";
  question: string | null;
  answer: string | null;
  /** 판매자가 적은 거절한 이유 */
  refusal: string | null;
  /** 손님이 운영자에게 부탁하며 적은 말 */
  dispute: string | null;
  /** 운영자가 정한 시각. 있으면 아무도 바꾸지 못한다. */
  settledAt: string | null;
  createdAt: string;
};
export type ReviewFit = "small" | "right" | "large";
/** POST /reviews. 답은 ReviewView. 받은 옷 하나에 한 번만 쓴다. */
export type NewReview = { orderItemId: string; stars: number; fit: ReviewFit; text: string; /** 내 키를 후기에 함께 보여 줄지 */ showHeight: boolean };
/** GET /products/:id/reviews와 GET /me/reviews의 답은 Page<ReviewView> */
export type ReviewView = {
  id: string;
  product: { id: string; name: string };
  /** 첫 글자만 남긴 이름. "민**" */
  name: string;
  heightCm: number | null;
  size: Size;
  stars: number;
  /** 연습 상품에 미리 달린 후기만 null */
  fit: ReviewFit | null;
  text: string;
  /** 판매자 답글 */
  answer: string | null;
  mine: boolean;
  createdAt: string;
};
/** POST /auth/login. 답은 Me */
export type LoginInput = { email: string; password: string };
/** POST /auth/signup. 가입하고 바로 로그인한다. 답은 Me */
export type SignupInput = LoginInput & { name: string; taste: Me["taste"] };
/** GET /me. 로그인하지 않았으면 401 UNAUTHENTICATED */
export type Me = {
  id: string;
  name: string;
  role: "member" | "operator";
  shop: { id: string; name: string; status: ShopStatus } | null;
  taste: "neat" | "easy" | "bold" | null;
  /** 맞춤 추천받기. 꺼져 있으면 추천에 치수와 본 옷을 쓰지 않는다. */
  personalized: boolean;
  /** 체형을 건너뛴 손님은 null */
  bodyProfile: BodyProfile | null;
};
export type ShopStatus = "review" | "needsInfo" | "approved" | "refused";
/** GET, POST, PUT /seller/shop. requestNote는 운영자가 고쳐 달라고 적은 말이나 거절한 이유. canReapply는 거절됐지만 한 번 다시 신청할 수 있는지 */
export type SellerShop = { id: string; name: string; status: ShopStatus; requestNote: string | null; canReapply: boolean };
/** GET /seller/shipments. 우리 가게가 보낼 주문. items에는 우리 가게의 옷만 있다. */
export type SellerShipment = Shipment & { orderId: string; orderNumber: string; orderedAt: string; canceledAt: string | null; buyerName: string; /** 취소한 주문이면 null */ receiver: Receiver | null; items: OrderItem[]; /** 밑단을 줄일 수선집. 줄일 옷이 없으면 null */ repairShop: string | null };
export type ShipmentTab = "new" | "sent" | "canceled";
/** PATCH /seller/returns/:id. asked는 되돌리기 */
export type ReturnDecision = { status: "accepted" | "asked" } | { status: "question"; question: string } | { status: "refused"; refusal: string };
/** PATCH /ops/returns/:id */
export type Settlement = "accepted" | "refused";
/** POST /seller/products에 { items }로, PUT /seller/products/:id에 그대로 보낸다. */
export type ListingInput = Pick<Product, "name" | "kind" | "price" | "fabric" | "note" | "detail" | "colors" | "sizes" | "imageUrls"> & {
  gender: NonNullable<Product["gender"]>;
  stock: (Stock & { left: number })[];
  /** 이상해 보이지만 판매자가 맞다고 한 칸. 예: "L.waistFlatCm" */
  confirmed: string[];
};
/** POST /seller/products/check. 올리기 전에 이상한 치수와 설명 초안을 받는다. 화면은 치수를 스스로 되묻고 초안만 쓴다. */
export type ListingCheck = Pick<ListingInput, "name" | "kind" | "fabric" | "colors" | "sizes" | "confirmed">;
export type ListingStatus = "review" | "fix" | "selling";
/** 판매자와 운영자가 보는 옷. model은 서버가 아직 채우지 않아 적지 않았다. */
export type ServerListing = { id: string; shopName: string; product: Product; stock: Stock[]; status: ListingStatus; /** 운영자가 고쳐 달라고 적은 말 */ requestNote: string | null; /** 운영자가 먼저 봐야 하는 이유 */ risk: string | null; evidence: Record<"left" | "right", { label: string; value: string; imageUrl: string | null }> | null; /** 옷이나 재고가 마지막으로 바뀐 시각 */ updatedAt: string };
/** PATCH /me. 답은 Me */
export type MeChange = Partial<Pick<Me, "name" | "taste" | "personalized">>;

/** POST /me/memories. 손님이 껄룩이의 "기억해 줘"를 눌렀을 때만 보낸다. text가 같은 것을 다시 보내면 새로 만들지 않고 지금 저장한 것으로 고친다. */
export type NewMemory = {
  /** 손님에게 다시 보여 줄 문장. 예: "치마는 안 입어요" */
  text: string;
  /** 좋아하면 true, 피하면 false */
  likes: boolean;
  /** 옷 찾기에 쓸 조건. 조건으로 바꿀 수 없는 말이면 비어 있다. maxPrice는 이 값(원) 아래를 좋아한다는 뜻이다. */
  conditions: { kinds?: GarmentKind[]; types?: string[]; colors?: ColorFamily[]; maxPrice?: number };
};
/** GET /me/memories의 답은 Page<Memory>. 지울 때는 DELETE /me/memories/:id */
export type Memory = NewMemory & { id: string; createdAt: string };
