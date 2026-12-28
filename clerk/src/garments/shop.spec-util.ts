import type { RequestListener } from "node:http";

/* 쇼핑몰 서버의 GET /products/changes와 GET /products/:id/reviews를 흉내 낸다. 답의 모양은 docs/api.md 3번, 5번, 10번에 있다. */

export const shopReview = (text: string, over: object = {}) => ({ id: "r", name: "김*", heightCm: 170, size: "M", stars: 5, fit: "right", text, answer: null, createdAt: "2026-12-28T00:00:00.000Z", ...over });

const pantsParts = { waistFlatCm: null, hipFlatCm: null, thighFlatCm: null, hemFlatCm: null, frontRiseCm: null, backRiseCm: null, inseamCm: null, lengthCm: null };
export const shopSize = (size: string, over: object = {}) => ({ size, kind: "pants", estimated: [] as string[], ...pantsParts, ...over });
export const shopProduct = (id: string, over: object = {}) => ({
  id, brand: "새 가게", name: "와이드 청바지", kind: "pants", gender: "female", price: 50000, salePrice: 45000, salePercent: 10, fabric: "면 100%", note: "", detail: "denim",
  colors: [{ name: "블루", hex: "#5a7699" }], sizes: [shopSize("M", { waistFlatCm: 38, hipFlatCm: 50 })], imageUrls: [], wornUrl: null, createdAt: "2026-12-28T00:00:00.000Z", soldCount: 0, reviewCount: 0, starAverage: null, reserveShipDate: null, ...over,
});

type Row = { productId: string; product: object | null; stock: unknown; changedAt: string };

export class FakeShop {
  private readonly rows = new Map<string, Row>();
  private clock = Date.parse("2026-12-28T00:00:00.000Z");
  /** 받은 주소의 뒷부분 */
  asked: URLSearchParams[] = [];
  /** 이 번째 요청부터 500을 답한다. */
  failsAt = Infinity;
  pageSize = 50;
  /** 옷 번호마다 달린 후기 */
  reviews = new Map<string, object[]>();
  /** 후기를 물은 옷 번호 */
  reviewsAsked: string[] = [];
  /** 이 옷의 후기를 물으면 500을 답한다. */
  reviewsFailOn = "";

  /** 겹쳐 받는 1분보다 길게 띄워서, 앞에서 바뀐 옷이 다음 답에 다시 나오지 않게 한다. */
  private put(productId: string, product: object | null, stock: unknown) {
    this.clock += 5 * 60_000;
    this.rows.set(productId, { productId, product, stock, changedAt: new Date(this.clock).toISOString() });
  }
  sell = (id: string, over: object = {}, stock: unknown = [{ size: "M", colorName: "블루", left: null }]) => this.put(id, shopProduct(id, over), stock);
  /** 가장 나중에 바뀐 옷보다 30초 먼저 바뀌었지만 이제야 보이는 옷. 늦게 끝난 트랜잭션이 이렇게 보인다. */
  sellLate = (id: string) => this.rows.set(id, { productId: id, product: shopProduct(id), stock: [], changedAt: new Date(this.clock - 30_000).toISOString() });
  stop = (id: string) => this.put(id, null, []);
  clear = () => this.rows.clear();

  answer: RequestListener = (request, response) => {
    const { pathname, searchParams: query } = new URL(request.url!, "http://shop");
    const reviewed = pathname.match(/^\/products\/([^/]+)\/reviews$/)?.[1];
    if (reviewed !== undefined) {
      this.reviewsAsked.push(reviewed);
      if (reviewed === this.reviewsFailOn) { response.writeHead(500).end("{}"); return; }
      const all = this.reviews.get(reviewed) ?? [];
      const from = Number(query.get("cursor") ?? 0);
      const to = from + Number(query.get("limit"));
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ items: all.slice(from, to), nextCursor: to < all.length ? String(to) : null, total: all.length }));
      return;
    }
    this.asked.push(query);
    if (this.asked.length >= this.failsAt) { response.writeHead(500).end("{}"); return; }
    const since = query.get("since");
    const found = [...this.rows.values()].filter(({ product, changedAt }) => (since ? changedAt >= since : product !== null)).sort((a, b) => a.changedAt.localeCompare(b.changedAt));
    const at = Number(query.get("cursor") ?? 0);
    const next = at + this.pageSize;
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ items: found.slice(at, next), nextCursor: next < found.length ? String(next) : null, total: found.length }));
  };
}
