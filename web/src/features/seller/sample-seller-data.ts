import type { GarmentKind, Product, ProductColor } from "@/features/catalog/catalog-types";
import { daysBefore } from "@/features/catalog/sample-products";
import type { Order } from "@/features/shell/shop-store";
import type { QuestionGroup } from "@/features/clerk/clerk-types";
import { toListing } from "./draft-rules";
import type { BatchAsk, BatchItem, Draft, DraftRow, Listing, ReturnRequest } from "./seller-types";

/* 모두 지어낸 예시다. AI가 자료를 읽는 부분도 아직 연결하지 않아서, 읽은 결과를 여기에 미리 적어 두었다. */

const colorHex: Record<string, string> = {
  검정: "#33312e", 아이보리: "#f3ead8", 베이지: "#d8bd95", 남색: "#34456b", 회색: "#a5a5a3", 하늘: "#a9cbe6", 분홍: "#eab6bf", 갈색: "#8a5f42", 초록: "#6d8461",
};
export const colorNames = Object.keys(colorHex);
export const color = (name: string): ProductColor => ({ name, hex: colorHex[name] });

type Shape = { kind: GarmentKind; detail: Product["detail"]; wide?: boolean; medium: Record<string, number> };
const shapes = {
  pants: { kind: "pants", detail: "plain", medium: { waist: 39.5, hip: 52, length: 102 } },
  wide: { kind: "pants", detail: "denim", wide: true, medium: { waist: 39.5, hip: 54, length: 103 } },
  tee: { kind: "top", detail: "plain", medium: { shoulder: 45, chest: 52, sleeve: 23, length: 67 } },
  knit: { kind: "top", detail: "knit", medium: { shoulder: 45, chest: 52, sleeve: 59, length: 65 } },
  skirt: { kind: "skirt", detail: "plain", medium: { waist: 36, hip: 50, length: 70 } },
  coat: { kind: "outer", detail: "coat", medium: { shoulder: 47, chest: 58, sleeve: 61, length: 106 } },
} satisfies Record<string, Shape>;

const rowsOf = (medium: Record<string, number>): DraftRow[] =>
  (["S", "M", "L"] as const).map((size, index) => ({
    size, stock: ["10"], values: Object.fromEntries(Object.entries(medium).map(([key, value]) => [key, String(value + (index - 1) * 2.5)])),
  }));

function makeDraft(id: string, name: string, shape: keyof typeof shapes, colorName: string, price: number, fabric = "면 100%"): Draft {
  const { kind, detail, medium } = shapes[shape];
  return { id, name, kind, detail, wide: shape === "wide", price: price ? String(price) : "", fabric, note: "", colors: [color(colorName)], rows: rowsOf(medium), confirmed: [] };
}

export const materials = {
  phone: { title: "휴대폰으로 찍기", text: "옷, 안쪽 라벨, 손으로 적은 사이즈표를 차례로 찍어요.", finds: ["사진", "치수", "재고", "옷감"] },
  message: { title: "거래처 메시지 붙여 넣기", text: "받은 사진과 글을 복사해서 그대로 붙여요.", finds: ["사진", "치수", "재고"] },
  link: { title: "내 사이트에서 가져오기", text: "사이트 주소를 넣으면 올려 둔 옷을 찾아와요.", finds: ["사진", "치수", "재고", "옷감", "판매가"] },
} as const;
export type MaterialKey = keyof typeof materials;
export const findable = ["사진", "치수", "재고", "옷감", "판매가"] as const;
export const isFound = (chosen: MaterialKey[], name: (typeof findable)[number]) => chosen.some((key) => (materials[key].finds as readonly string[]).includes(name));

/** 종이 사이즈표만 있으면 L 허리 39.0을 390으로 잘못 읽는다. 다른 자료가 함께 있으면 맞게 읽는다. */
export function readMaterials(chosen: MaterialKey[]): Draft {
  const paperOnly = !chosen.includes("message") && !chosen.includes("link");
  const row = (size: "S" | "M" | "L", waist: string, hip: string, length: string): DraftRow => ({ size, values: { waist, hip, length }, stock: ["10", "10"] });
  return {
    id: `cotton-pants-${Date.now()}`, name: "일자 면바지", kind: "pants", detail: "plain", price: isFound(chosen, "판매가") ? "39000" : "", fabric: isFound(chosen, "옷감") ? "면 100%" : "",
    note: "군더더기 없이 곧게 떨어지는 면바지예요. 허리부터 밑단까지 폭이 고르게 이어져 어떤 상의와도 잘 어울려요.",
    colors: [color("검정"), color("베이지")], rows: [row("S", "35", "49", "98"), row("M", "37", "51.5", "100"), row("L", paperOnly ? "390" : "39", "54", "102")], confirmed: [],
  };
}

const batchSource: [string, keyof typeof shapes, string, number][] = [
  ["와이드 데님", "wide", "남색", 49000], ["리본 블라우스", "tee", "분홍", 42000], ["반팔 니트", "tee", "초록", 38000], ["주름 치마", "skirt", "회색", 0],
  ["코튼 팬츠", "pants", "베이지", 39000], ["기본 반팔티", "tee", "아이보리", 19000], ["울 코트", "coat", "검정", 189000], ["골지 니트", "knit", "아이보리", 45000],
  ["밴딩 슬랙스", "pants", "검정", 43000], ["에이라인 치마", "skirt", "갈색", 36000], ["오버핏 티", "tee", "하늘", 47000], ["트렌치코트", "coat", "베이지", 159000],
  ["골덴 바지", "wide", "갈색", 52000], ["보트넥 니트", "knit", "분홍", 44000], ["회색 반팔티", "tee", "회색", 24000], ["데님 치마", "skirt", "남색", 41000],
  ["기모 바지", "pants", "회색", 37000], ["하프 코트", "coat", "회색", 139000], ["남색 니트", "knit", "남색", 48000], ["린넨 바지", "wide", "아이보리", 46000],
  ["헨리넥 티", "tee", "초록", 27000], ["롱 치마", "skirt", "검정", 45000], ["겨울 코트", "coat", "남색", 199000], ["베이직 니트", "knit", "갈색", 43000],
];
const batchAsks: BatchAsk[] = ["size", "fabric", "photos", "price"];

export function readBatch(): BatchItem[] {
  const stamp = Date.now();
  return batchSource.map(([name, shape, colorName, price], index) => {
    const draft = makeDraft(`batch-${stamp}-${index}`, name, shape, colorName, price, index === 1 ? "" : undefined);
    if (index === 0) draft.rows[2].values.waist = "420";
    return { draft, ask: batchAsks[index] ?? null, answer: null };
  });
}

/** 옷을 가져오지 못한 까닭. closed는 사이트가 안 열릴 때, unproven은 본인 사이트인지 확인하지 못했을 때, empty는 옷을 못 찾았을 때 */
export type SiteProblem = "closed" | "unproven" | "empty";
/** 임시: 못 가져왔을 때의 화면을 눌러 보는 주소. 서버가 사이트를 읽게 되면 지우고 서버의 답을 쓴다. */
const problemSites: Record<string, SiteProblem> = { "closed.test": "closed", "unproven.test": "unproven", "empty.test": "empty" };
export const siteProblem = (host: string): SiteProblem | null => problemSites[host] ?? null;

/** 판매자 사이트에서 읽은 옷. 두 벌은 되물을 것이 있게 둔다. 재고는 사이트에 안 나와서 판매자가 적은 값을 쓴다. 같은 사이트를 다시 읽으면 번호도 같다. */
export function readSite(site: string, stock: string): BatchItem[] {
  return batchSource.slice(4).filter(([, , , price]) => price > 0).slice(0, 18).map(([name, shape, colorName, price], index) => {
    const draft = makeDraft(`site-${site}-${index}`, name, shape, colorName, price);
    const ask: BatchAsk | null = name === "골덴 바지" ? "size" : name === "기모 바지" ? "fabric" : null;
    if (ask === "size") draft.rows[2].values.waist = "420";
    if (ask === "fabric") draft.fabric = "";
    draft.rows = draft.rows.map((row) => ({ ...row, stock: [stock] }));
    return { draft, ask, answer: null };
  });
}

export function sampleListings(): Listing[] {
  const longWaist = makeDraft("seed-chino", "치노 팬츠", "pants", "베이지", 42000);
  longWaist.rows[2].values.waist = "420";
  return [
    toListing(makeDraft("seed-cashmere", "캐시미어 100% 니트", "knit", "베이지", 29000, "캐시미어 100%"), "온결", {
      risk: "옷감 설명과 라벨이 달라요",
      evidence: { left: { label: "판매자가 적은 옷감", value: "캐시미어 100%" }, right: { label: "라벨 사진 속 옷감", value: "캐시미어 10%, 울 90%" } },
    }),
    toListing(longWaist, "솔기"),
    toListing(makeDraft("seed-coat", "울 코트", "coat", "회색", 189000, "울 80%, 나일론 20%"), "느린재단", {
      risk: "다른 판매자의 상품과 사진이 같아요",
      evidence: { left: { label: "느린재단이 넣은 사진", value: "울 코트, 189,000원", hasPicture: true }, right: { label: "온결이 먼저 올린 사진", value: "울 롱 코트, 210,000원", hasPicture: true } },
    }),
    toListing(makeDraft("seed-shirt", "기본 셔츠", "tee", "아이보리", 10000000), "솔기", {
      risk: "비슷한 셔츠보다 훨씬 비싸요",
      evidence: { left: { label: "비슷한 셔츠의 가격", value: "29,000원에서 45,000원" }, right: { label: "솔기가 적은 가격", value: "10,000,000원" } },
    }),
    toListing(makeDraft("seed-rib", "골지 티", "tee", "하늘", 22000), "온결"),
    toListing(makeDraft("seed-aline", "에이라인 스커트", "skirt", "초록", 38000), "온결"),
    toListing(makeDraft("seed-wool-knit", "울 니트", "knit", "회색", 57000, "울 100%"), "느린재단"),
  ];
}

export const sampleApplicants = [
  { id: "wardrobe", name: "모두의 옷장", missing: ["사업자등록번호", "정산 계좌"] },
  { id: "haru-knit", name: "하루니트", missing: [] as string[] },
];
export const applicantFields = ["가게 이름", "사업자등록번호", "정산 계좌", "반품 주소"];

export type Payout = { shopName: string; sales: number; returned: number; held: number };
export const samplePayouts: Payout[] = [
  { shopName: "온결", sales: 3900000, returned: 120000, held: 0 },
  { shopName: "느린재단", sales: 2450000, returned: 0, held: 0 },
  { shopName: "솔기", sales: 1780000, returned: 0, held: 96000 },
];
/** 수수료는 아직 정하지 않았다. 계산이 보이도록 넣은 예시 값이다. */
export const SAMPLE_FEE_PERCENT = 10;
export const payoutBase = (payout: Payout) => payout.sales - payout.returned - payout.held;
export const payoutAmount = (payout: Payout) => Math.round((payoutBase(payout) * (100 - SAMPLE_FEE_PERCENT)) / 100);

const sampleShopSource: [string, keyof typeof shapes, string, number][] = [
  ["일자 코튼 팬츠", "pants", "베이지", 39000], ["부츠컷 데님", "wide", "남색", 48000], ["울 블렌드 슬랙스", "pants", "회색", 56000], ["카고 팬츠", "wide", "초록", 45000],
  ["조거 팬츠", "pants", "검정", 32000], ["트위드 스커트", "skirt", "아이보리", 41000], ["랩 스커트", "skirt", "갈색", 37000], ["워싱 데님", "wide", "하늘", 46000],
];

/** "판매자로 로그인"을 누르면 채워 넣는 옷, 주문, 반품 신청 */
export function sampleShopData(shopName: string): { listings: Listing[]; orders: Order[]; returns: ReturnRequest[]; questions: QuestionGroup[] } {
  const listings = sampleShopSource.map(([name, shape, colorName, price], index): Listing => {
    const listing = toListing(makeDraft(`own-${index}`, name, shape, colorName, price), shopName);
    return { ...listing, product: { ...listing.product, createdAt: daysBefore(12 + index) }, status: index === 7 ? "review" : "selling" };
  });
  const line = (index: number, size: "S" | "M" | "L", quantity: number) => ({
    id: `own-line-${index}-${size}`, productId: listings[index].id, size, colorName: listings[index].draft.colors[0].name, hemCutCm: 0, quantity, checked: true,
  });
  const lines = [line(0, "M", 8), line(0, "L", 3), line(1, "M", 4), line(2, "S", 2), line(5, "M", 5)];
  const total = lines.reduce((sum, item) => sum + item.quantity * listings.find(({ id }) => id === item.productId)!.product.price, 0);
  return {
    listings,
    orders: [{ id: "own-orders", orderedAt: "2026-12-20T03:00:00.000Z", lines, total, isSample: true }],
    returns: [{ id: "own-return", line: { ...lines[3], quantity: 1 }, buyerName: "지훈", misfit: "길이", triedFit: "4cm 김", status: "asked", question: "", answer: "" }],
    questions: [{ id: "own-question", productId: listings[0].id, topic: "wash", title: "세탁은 어떻게 하나요?", phrases: ["물빨래 되나요?", "드라이 맡겨야 해요?", "세탁기에 돌려도 되나요?"], count: 12, isMine: false, answer: "" }],
  };
}
