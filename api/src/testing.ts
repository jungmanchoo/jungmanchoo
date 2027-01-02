import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module.js";
import { useBodyParsers } from "./body-parser.js";
import { Db } from "./db.js";
import type { Prisma } from "./generated/prisma/client.js";

/** 테스트에서만 쓰는 도우미. 서버를 켜고, 부르고, 값을 넣는다. */
export async function startApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
  useBodyParsers(app);
  await app.listen(0, "127.0.0.1");
  const url = await app.getUrl();
  const db = app.get(Db);

  return {
    db,
    close: () => app.close(),

    async ask(method: string, path: string, { body, cookie = "", headers = {}, signal }: { body?: unknown; cookie?: string; headers?: Record<string, string>; signal?: AbortSignal } = {}) {
      const response = await fetch(url + path, { method, headers: { "Content-Type": "application/json", cookie, ...headers }, body: JSON.stringify(body), signal });
      const text = await response.text();
      return {
        status: response.status,
        body: text ? JSON.parse(text) : null,
        /** 받은 쿠키들. 그대로 다음 요청의 cookie에 넣는다. */
        cookie: response.headers.getSetCookie().map((each) => each.split(";")[0]).join("; "),
      };
    },

    /** 브랜드 하나와 그 옷들. 테스트마다 이름이 다른 브랜드를 만들어서 서로의 옷이 섞이지 않게 한다. */
    async shop(brand: string, products: Partial<Prisma.ProductUncheckedCreateInput>[]) {
      const { id: brandId } = await db.brand.create({ data: { name: brand } });
      const made = [];
      for (const product of products) {
        made.push(await db.product.create({ data: { brandId, name: "옷", kind: "top", price: 10000, salePrice: product.price ?? 10000, status: "selling", listedAt: new Date(), ...product } }));
      }
      return made;
    },

    /** 상품에 검정 M 하나를 더하고 재고를 넣는다. */
    async stock(productId: string, stock: number | null, colorName = "검정") {
      const color = await db.productColor.create({ data: { productId, name: colorName, hex: "#000000", family: "black" } });
      const size = await db.productSize.upsert({ where: { productId_label: { productId, label: "M" } }, update: {}, create: { productId, label: "M" } });
      return db.productVariant.create({ data: { productId, colorId: color.id, sizeId: size.id, stock } });
    },
  };
}
export type TestApp = Awaited<ReturnType<typeof startApp>>;

let people = 0;
/** 가입하고 로그인한 손님 */
export async function join({ ask }: TestApp) {
  const { body, cookie } = await ask("POST", "/auth/signup", { body: { email: `${process.pid}-${++people}-${crypto.randomUUID()}@example.com`, password: "correct horse", name: "민준" } });
  return { id: body.id as string, cookie };
}
