import { afterAll, beforeAll, expect, test } from "vitest";
import type { Db } from "../db.js";
import { startApp, type TestApp } from "../testing.js";
import { searchGroups } from "./search-words.js";

let app: TestApp;
let db: Db;
let shop: TestApp["shop"];
beforeAll(async () => {
  app = await startApp();
  ({ db, shop } = app);
});
afterAll(() => app?.close());

async function ask(path: string, query: Record<string, string | string[]> = {}) {
  const params = new URLSearchParams(Object.entries(query).flatMap(([key, value]) => [value].flat().map((each) => [key, each])));
  const { status, body } = await app.ask("GET", `${path}?${params}`);
  return { status, body };
}
const names = async (query: Record<string, string | string[]>) => (await ask("/products", query)).body.items.map(({ name }: { name: string }) => name);

/** 옷을 사고 후기를 남긴다. */
async function buy(productId: string, quantity: number, { stars, canceled = false }: { stars?: number; canceled?: boolean } = {}) {
  const { brandId } = await db.product.findUniqueOrThrow({ where: { id: productId } });
  const variant = (await db.productVariant.findFirst({ where: { productId } })) ?? (await app.stock(productId, null));
  const user = await db.user.create({ data: { name: "손님" } });
  const order = await db.order.create({
    data: { userId: user.id, idempotencyKey: "key", goods: 0, hems: 0, discount: 0, shipping: 0, total: 0, payWay: "card", receiverName: "", receiverPhone: "", address: "", canceledAt: canceled ? new Date() : null },
  });
  const shipment = await db.shipment.create({ data: { orderId: order.id, brandId } });
  const item = await db.orderItem.create({ data: { shipmentId: shipment.id, productId, variantId: variant.id, name: "옷", colorName: "검정", colorHex: "#000000", sizeLabel: "M", quantity, price: 0 } });
  if (stars) await db.review.create({ data: { orderItemId: item.id, userId: user.id, productId, stars, fit: "right", text: "좋아요" } });
}

test("상세는 모르는 치수를 null로, 추정한 치수의 이름을 estimated로 준다", async () => {
  const [pants] = await shop("상세가게", [{
    name: "슬랙스", kind: "pants", detail: "crease", price: 99000, salePrice: 69000, listedAt: new Date("2026-12-20T00:00:00Z"), reserveShipDate: new Date("2027-01-08"),
    colors: { create: [{ name: "블랙", hex: "#000000", family: "black", sortOrder: 1 }, { name: "차콜", hex: "#6c6e74", family: "gray", sortOrder: 0 }] },
    sizes: { create: [{ label: "L", sortOrder: 1 }, { label: "M", sortOrder: 0, measurements: { create: [{ part: "waist_flat", cm: 40 }, { part: "front_rise", cm: 28.5, isEstimated: true }] } }] },
  }]);
  const colors = await db.productColor.findMany({ where: { productId: pants.id }, orderBy: { sortOrder: "asc" } });
  const sizes = await db.productSize.findMany({ where: { productId: pants.id }, orderBy: { sortOrder: "asc" } });
  await db.productVariant.createMany({ data: [
    { productId: pants.id, colorId: colors[1].id, sizeId: sizes[0].id, stock: 0 },
    { productId: pants.id, colorId: colors[0].id, sizeId: sizes[1].id, stock: null },
    { productId: pants.id, colorId: colors[0].id, sizeId: sizes[0].id, stock: 3 },
  ] });
  await db.productImage.createMany({ data: [{ productId: pants.id, kind: "back", url: "b.jpg", sortOrder: 1 }, { productId: pants.id, kind: "worn", url: "c.jpg", sortOrder: 2 }, { productId: pants.id, kind: "front", url: "a.jpg", sortOrder: 0 }] });

  const unknown = { waistFlatCm: null, hipFlatCm: null, thighFlatCm: null, hemFlatCm: null, frontRiseCm: null, backRiseCm: null, inseamCm: null, lengthCm: null };
  expect(await ask(`/products/${pants.id}`)).toEqual({
    status: 200,
    body: {
      product: {
        id: pants.id, brand: "상세가게", name: "슬랙스", kind: "pants", gender: null, price: 99000, salePrice: 69000, salePercent: 30, fabric: "", note: "", detail: "crease",
        colors: [{ name: "차콜", hex: "#6c6e74" }, { name: "블랙", hex: "#000000" }],
        sizes: [{ size: "M", kind: "pants", estimated: ["frontRiseCm"], ...unknown, waistFlatCm: 40, frontRiseCm: 28.5 }, { size: "L", kind: "pants", estimated: [], ...unknown }],
        imageUrls: ["a.jpg", "b.jpg", "c.jpg"], wornUrl: "c.jpg", createdAt: "2026-12-20T00:00:00.000Z", reserveShipDate: "2027-01-08", soldCount: 0, reviewCount: 0, starAverage: null,
      },
      stock: [{ size: "M", colorName: "차콜", left: 3 }, { size: "M", colorName: "블랙", left: 0 }, { size: "L", colorName: "차콜", left: null }],
      viewerCount: null,
      similarBodies: null,
    },
  });
});

test("없는 옷과 아직 팔지 않는 옷은 상세가 404이고 목록에 나오지 않는다", async () => {
  const [review, fix] = await shop("준비중", [{ status: "review", listedAt: null }, { status: "fix", listedAt: null }]);
  for (const id of [review.id, fix.id, "00000000-0000-7000-8000-00000000ffff", "없는번호"]) {
    expect(await ask(`/products/${id}`)).toEqual({ status: 404, body: { code: "PRODUCT_NOT_FOUND", message: "없는 상품이에요." } });
  }
  expect((await ask("/products", { brand: "준비중" })).body).toEqual({ items: [], nextCursor: null, total: 0 });
});

test("원화가 아닌 옷은 원래 돈으로 저장되지만 판매 중으로 바꿀 수 없다", async () => {
  const [coat] = await app.shop("해외가게", [{ status: "review", listedAt: null, price: 480, currency: "GBP" }]);
  expect(coat).toMatchObject({ price: 480, currency: "GBP" });
  await expect(app.db.product.update({ where: { id: coat.id }, data: { status: "selling", listedAt: new Date() } })).rejects.toThrow("products_currency");
  await expect(app.shop("돈이름가게", [{ currency: "파운드", status: "review" }])).rejects.toThrow("products_currency");
  const [shirt] = await app.shop("원화가게", [{}]);
  expect(shirt).toMatchObject({ status: "selling", currency: "KRW" });
});

test("팔린 수는 취소한 주문을 빼고, 후기가 여러 개여도 부풀지 않는다", async () => {
  const [shirt] = await shop("집계가게", [{}]);
  await buy(shirt.id, 2, { stars: 5 });
  await buy(shirt.id, 1, { stars: 4 });
  await buy(shirt.id, 10, { canceled: true });
  expect((await ask(`/products/${shirt.id}`)).body.product).toMatchObject({ soldCount: 3, reviewCount: 2, starAverage: 4.5 });
});

test("순서마다 맞게 줄을 세운다", async () => {
  const day = (date: number) => new Date(Date.UTC(2026, 11, date));
  const [a, b, c] = await shop("순서가게", [
    { name: "가", price: 30000, listedAt: day(3) },
    { name: "나", price: 20000, salePrice: 10000, listedAt: day(1) },
    { name: "다", price: 50000, salePrice: 45000, listedAt: day(2) },
  ]);
  await buy(a.id, 1, { stars: 5 });
  await buy(b.id, 5, { stars: 5 });
  await buy(b.id, 1, { stars: 5 });
  await buy(c.id, 3);
  const order = async (sort?: string) => (await names({ brand: "순서가게", ...(sort && { sort }) })).join("");
  expect(await order()).toBe("나다가");
  expect(await order("sold")).toBe("나다가");
  expect(await order("review")).toBe("나가다");
  expect(await order("star")).toBe("나가다");
  expect(await order("new")).toBe("가다나");
  expect(await order("cheap")).toBe("나가다");
  expect(await order("expensive")).toBe("다가나");
  expect(await order("sale")).toBe("나다가");
});

test("인기순은 팔린 옷이 먼저 나오고, 팔린 수가 같은 옷은 올린 순서와 다르게 섞인다", async () => {
  const listed = await shop("새가게", Array.from({ length: 12 }, (_, index) => ({ name: `옷${index}`, price: 10000, listedAt: new Date("2026-12-01") })));
  await buy(listed[0].id, 1);
  const popular = await names({ brand: "새가게", sort: "popular" });
  const newest = await names({ brand: "새가게", sort: "new" });
  expect(popular[0]).toBe("옷0");
  expect(popular.slice(1)).not.toEqual(newest.slice(0, 11));
  expect([...popular].sort()).toEqual([...newest].sort());
  expect(await names({ brand: "새가게", sort: "popular" })).toEqual(popular);

  const paged: string[] = [];
  let cursor: string | null = null;
  do {
    const { body }: { body: { items: { name: string }[]; nextCursor: string | null } } = await ask("/products", { brand: "새가게", sort: "popular", limit: "5", ...(cursor && { cursor }) });
    paged.push(...body.items.map(({ name }) => name));
    cursor = body.nextCursor;
  } while (cursor);
  expect(paged).toEqual(popular);
});

test("조건으로 거른다", async () => {
  await shop("조건가게", [
    { name: "울 코트", kind: "outer", gender: "female", price: 90000, note: "100% 울", colors: { create: [{ name: "크림", hex: "#ffffee", family: "white" }] } },
    { name: "데님", kind: "pants", gender: "male", price: 50000, salePrice: 40000, colors: { create: [{ name: "인디고", hex: "#223366", family: "navy" }, { name: "먹색", hex: "#111111", family: "black" }] } },
    { name: "니트", kind: "top", gender: "unisex", price: 35000 },
    { name: "티셔츠", kind: "top", price: 20000 },
  ]);
  const find = async (query: Record<string, string | string[]>) => (await names({ brand: "조건가게", sort: "expensive", ...query })).join();
  expect(await find({ kind: "top" })).toBe("니트,티셔츠");
  expect(await find({ gender: "female" })).toBe("울 코트,니트,티셔츠");
  expect(await find({ gender: "unisex" })).toBe("니트");
  expect(await find({ color: ["white", "black"] })).toBe("울 코트,데님");
  expect(await find({ minPrice: "35000", maxPrice: "40000" })).toBe("데님,니트");
  expect(await find({ onSale: "true" })).toBe("데님");
  expect(await find({ q: "조건가게 겉옷  크림" })).toBe("울 코트");
  expect(await find({ q: "아우터" })).toBe("울 코트");
  expect(await find({ q: "니트 바지" })).toBe("");
  // %와 _는 아무 글자가 아니라 그 글자다.
  expect(await find({ q: "%" })).toBe("울 코트");
  expect(await find({ q: "_" })).toBe("");
  expect(await find({ q: "코트".normalize("NFD") })).toBe("울 코트");
  expect(await find({ q: "'; DROP TABLE products; --" })).toBe("");
});

test("낱말은 뜻이 같은 말로도 찾고, 영어는 낱말 전체만, 종류를 가리키는 말은 그 종류만 찾는다", async () => {
  const color = (name: string, family: "black" | "red") => ({ create: [{ name, hex: "#000000", family }] });
  await shop("동의어가게", [
    { name: "Wool Coat", kind: "outer", price: 190000, colors: color("블랙", "black") },
    { name: "트랙 자켓", kind: "outer", price: 180000 },
    { name: "Harrington Jacket", kind: "outer", price: 170000 },
    { name: "울 재킷", kind: "outer", price: 160000 },
    { name: "Wide Denim", kind: "pants", price: 150000 },
    { name: "데님 셔츠", kind: "top", price: 140000 },
    { name: "Light Down Jumper", kind: "outer", price: 130000 },
    { name: "Button-Down Coach Blouson", kind: "outer", price: 120000, note: "버튼 다운 여밈" },
    { name: "Basic Sweatshirt", kind: "top", price: 110000 },
    { name: "Wool Sweater", kind: "top", price: 100000, note: "코트 안에 입기 좋아요" },
    { name: "Tailored Pants", kind: "pants", price: 90000, colors: color("블랙", "black") },
    { name: "체크 스커트", kind: "skirt", price: 80000, colors: color("Red", "red") },
  ]);
  const find = async (q: string) => (await names({ brand: "동의어가게", sort: "expensive", q })).join();
  expect(await find("코트")).toBe("Wool Coat,Wool Sweater");
  // 뜻이 같은 말은 종류가 맞는 옷만 더한다. 니트 설명의 "코트"는 coat로는 안 나온다.
  expect(await find("COAT")).toBe("Wool Coat");
  for (const q of ["재킷", "자켓", "jacket", "Jacket"]) expect(await find(q), q).toBe("트랙 자켓,Harrington Jacket,울 재킷");
  for (const q of ["검정 바지", "검은색 바지", "검정색 팬츠", "black pants"]) expect(await find(q), q).toBe("Tailored Pants");
  for (const q of ["블랙", "black", "BLACK", "검정"]) expect(await find(q), q).toBe("Wool Coat,Tailored Pants");
  // 붙여 쓴 말은 표에 있는 두 낱말로 나눌 수 있을 때만 나눈다.
  for (const q of ["검정바지", "검은색바지", "블랙팬츠"]) expect(await find(q), q).toBe("Tailored Pants");
  expect(await find("검정코트")).toBe("Wool Coat");
  expect(await find("빨간치마")).toBe("체크 스커트");
  for (const q of ["흰색바지", "검정모자"]) expect(await find(q), q).toBe("");
  expect(await find("청바지")).toBe("Wide Denim");
  expect(await find("패딩")).toBe("Light Down Jumper");
  expect(await find("맨투맨")).toBe("Basic Sweatshirt");
  expect(await find("레드")).toBe("체크 스커트");
  // 손님이 적은 말은 지금처럼 글자 일부도 찾는다.
  expect(await find("tailor")).toBe("Tailored Pants");
  expect(await find("Wool")).toBe("Wool Coat,Wool Sweater");
});

// 서버는 PostgreSQL에서, 연습 서버는 JavaScript에서 같은 정규식을 돌린다.
test("검색어 표의 정규식은 PostgreSQL과 JavaScript에서 똑같이 맞는다", async () => {
  const samples = [
    "button-down shirt", "버튼 다운 자켓", "버튼다운 점퍼", "light down", "덕다운점퍼", "다운 자켓", "t-shirt", "t shirt", "sweat shirt", "check shirt", "dress shirt", "드레스 셔츠",
    "티셔츠", "티 셔츠", "스웨트 셔츠", "체크셔츠", "tailored", "red", "스레드", "레드색", "다크 레드", "해보라", "연보라", "시카고", "카고", "아이스크림", "크림", "블루종", "블루",
    "그레이프", "그레이", "와인딩", "knit hoody", "knit pullover", "플리티드 진", "sweater", "sweatshirt", "raincoat", "long sleeve",
  ];
  for (const { find } of searchGroups) {
    const [{ hits }] = await db.$queryRaw<[{ hits: boolean[] }]>`SELECT array_agg(s ~ ${find} ORDER BY n) AS hits FROM unnest(${samples}::text[]) WITH ORDINALITY AS t(s, n)`;
    expect(hits, find).toEqual(samples.map((sample) => new RegExp(find).test(sample)));
  }
});

test("적는 동안 파는 옷의 이름과 브랜드를 보여 주고, 그 이름을 그대로 검색하면 옷이 나온다", async () => {
  await shop("쿼카 상점", [
    { name: "와이드  쿼카 슬랙스\t\t", kind: "pants" },
    { name: "쿼카 울 코트", kind: "outer" },
    { name: "쿼카 울 코트", kind: "outer" },
    { name: "Quokka Wool Coat", kind: "outer" },
    { name: "Quokka Coat Print Tee", kind: "top" },
    { name: "쿼카 하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열", kind: "top" },
    { name: `쿼카${"긴".repeat(99)}`, kind: "top" },
    { name: "쿼카 준비 중", status: "review", listedAt: null },
  ]);
  await shop("쿼카빈가게", []);
  const suggest = async (q: string) => (await ask("/products/suggestions", { q })).body;

  // 적은 말로 시작하는 이름이 먼저 나온다. 같은 이름, 검색할 수 없게 긴 이름, 팔지 않는 옷과 옷이 없는 브랜드는 나오지 않는다.
  expect(await suggest("쿼카")).toEqual({ brands: ["쿼카 상점"], names: ["쿼카 울 코트", "와이드 쿼카 슬랙스"] });
  expect(await suggest("쿼카울코")).toEqual({ brands: [], names: ["쿼카 울 코트"] });
  expect(await suggest("QUOKKA 코트")).toEqual({ brands: [], names: ["Quokka Wool Coat"] });
  expect(await suggest("쿼카%")).toEqual({ brands: [], names: [] });
  expect(await suggest("  ")).toEqual({ brands: [], names: [] });
  for (const name of ["쿼카 울 코트", "와이드 쿼카 슬랙스", "Quokka Wool Coat"]) expect((await names({ q: name })).map((found: string) => found.trim().replace(/\s+/g, " "))).toContain(name);

  expect((await ask("/products/suggestions")).status).toBe(400);
  expect((await ask("/products/suggestions", { q: "가".repeat(101) })).status).toBe(400);
});

test("한글을 적는 사이에는 이어질 수 있는 이름만 보여 주고, 추천된 옷은 Enter를 눌러도 나온다", async () => {
  await shop("너구리 상점", [
    { name: "너구리 일자 슬랙스", kind: "pants" },
    { name: "너구리 롱 코트 나일론", kind: "outer" },
    { name: "너구리 가바딘", kind: "pants" },
    { name: "너구리 스웨터", kind: "top" },
  ]);
  const suggest = async (q: string) => (await ask("/products/suggestions", { q })).body;
  const typing = {
    "너구리 일자 슬랙스": ["너구리 일자 슬래", "너구리일자슬래", "너구리 일자 슬랛", "너구리 일자 스", "너구리 일자 ㅅ"],
    "너구리 롱 코트 나일론": ["너구리 롱 콭", "너구리롱코ㅌ", "너구리 ㅋ", "너구리 콭", "롱 나이"],
    "너구리 스웨터": ["너구리 스우", "너구리 스웨ㅌ", "너구리 스윁"],
  };
  for (const [name, words] of Object.entries(typing)) for (const word of words) expect((await suggest(word)).names, word).toEqual([name]);
  // 다 적은 말에 맞는 옷이 없으면 비슷한 글자의 옷을 보여 주지 않는다.
  for (const word of ["너구리 가방", "너구리 롱 코튼", "롱 가바", "너구리 (", "너구리 슬래%"]) expect(await suggest(word), word).toEqual({ brands: [], names: [] });

  expect(await names({ q: "일자슬랙스", brand: "너구리 상점" })).toEqual(["너구리 일자 슬랙스"]);
  expect(await names({ q: "너구리상점 롱코트" })).toEqual(["너구리 롱 코트 나일론"]);
  // 두 낱말에 걸친 글자는 찾지 않는다.
  expect(await names({ q: "트나", brand: "너구리 상점" })).toEqual([]);
});

test("옷이 많아도 브랜드와 이름을 더해 여섯 줄까지만 보여 준다", async () => {
  for (const brand of ["미어캣가", "미어캣나", "미어캣다"]) await shop(brand, [1, 2, 3].map((each) => ({ name: `미어캣 ${brand} ${each}` })));
  const { brands, names } = (await ask("/products/suggestions", { q: "미어캣" })).body;
  expect(brands).toEqual(["미어캣가", "미어캣나"]);
  expect(names).toHaveLength(4);
});

test("cursor로 끝까지 넘기면 값이 같은 옷도 빠지거나 겹치지 않는다", async () => {
  const made = await shop("쪽가게", Array.from({ length: 7 }, (_, index) => ({ name: `${index}`, price: index < 5 ? 10000 : 20000 })));
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const { body }: { body: { items: { id: string }[]; nextCursor: string | null; total: number } } = await ask("/products", { brand: "쪽가게", sort: "cheap", limit: "3", ...(cursor && { cursor }) });
    expect(body.total).toBe(seen.length === 0 ? 7 : 8);
    seen.push(...body.items.map(({ id }) => id));
    cursor = body.nextCursor;
    // 넘기는 사이에 새 옷이 앞에 끼어들어도 뒤가 밀리지 않는다.
    if (seen.length === 3) await db.product.create({ data: { brandId: made[0].brandId, name: "새 옷", kind: "top", price: 5000, salePrice: 5000, status: "selling", listedAt: new Date() } });
  } while (cursor);
  expect(seen).toHaveLength(7);
  expect(new Set(seen)).toEqual(new Set(made.map(({ id }) => id)));
});

test("틀린 조건과 아직 만들지 않은 조건은 400을 답한다", async () => {
  const { nextCursor } = (await ask("/products", { brand: "쪽가게", sort: "cheap", limit: "1" })).body;
  const wrong: [Record<string, string>, string][] = [
    [{ limit: "0" }, "limit: 1부터 50까지의 정수로 적어 주세요."],
    [{ limit: "51" }, "limit: 1부터 50까지의 정수로 적어 주세요."],
    [{ minPrice: "" }, "minPrice: 0부터 999999999까지의 정수로 적어 주세요."],
    [{ q: "\u0000" }, "q: 쓸 수 없는 글자가 있어요."],
    [{ q: "가 ".repeat(11) }, "q: 낱말은 10개까지 찾을 수 있어요."],
    [{ cursor: "abc" }, "cursor: 같은 조건으로 받은 nextCursor를 그대로 보내 주세요."],
    [{ cursor: nextCursor, sort: "new" }, "cursor: 같은 조건으로 받은 nextCursor를 그대로 보내 주세요."],
    [{ fit: "only" }, "fit: 아직 만들지 않은 조건이에요."],
    [{ sort: "fitting" }, "sort: 아직 만들지 않은 순서예요."],
  ];
  for (const [query, detail] of wrong) expect(await ask("/products", query)).toMatchObject({ status: 400, body: { code: "BAD_REQUEST", details: [detail] } });
  const unknown: Record<string, string>[] = [{ kind: "hat" }, { color: "검정" }, { sort: "random" }];
  for (const query of unknown) expect((await ask("/products", query)).status).toBe(400);
});
