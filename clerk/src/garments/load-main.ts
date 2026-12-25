import { existsSync, readFileSync } from "node:fs";
import pg from "pg";
import { readDataEnv } from "../env.js";
import type { Garment } from "../garment.js";
import { makeEmbed } from "../llm.js";
import { readCrawl, readPhotos } from "./from-crawl.js";
import { loadInto } from "./shop.js";

const usage = "쓰는 법: node dist/garments/load-main.js sample | <crawl.db> [<사진 보고 채운 값.json>] | --shop <crawl.db> [<사진 보고 채운 값.json>]";
const shop = process.argv[2] === "--shop";
const [source, photoFile, ...extra] = process.argv.slice(shop ? 3 : 2);
if (!source || extra.length > 0 || (source === "sample" && (shop || photoFile))) throw new Error(usage);
if (source !== "sample" && !existsSync(source)) throw new Error(`${source} 파일이 없습니다. ${usage}`);

if (existsSync(".env")) process.loadEnvFile();
const { databaseUrl, embed } = readDataEnv(process.env);
const garments: Garment[] = source === "sample"
  ? JSON.parse(readFileSync(new URL("../../data/samples.json", import.meta.url), "utf8"))
  : readCrawl(source, photoFile ? readPhotos(JSON.parse(readFileSync(photoFile, "utf8"))) : {});
if (!embed && !shop) console.log("EMBED_API_KEY가 없어 뜻 숫자 없이 넣습니다.");

const db = new pg.Client({ connectionString: databaseUrl });
await db.connect();
try {
  const { loaded, rejected, left, missing } = await loadInto(db, embed ? makeEmbed(embed) : null, garments, shop);
  for (const { id, reason } of [...left, ...rejected]) console.log(`뺌 ${id}: ${reason}`);
  for (const { id, reason } of missing) console.log(`못 넣은 판매 상품 ${id}: ${reason}`);
  console.log(`넣은 옷 ${loaded}벌, 뺀 옷 ${left.length + rejected.length}벌`);
  if (shop) console.log(`팔고 있는데 넣지 못한 상품 ${missing.length + rejected.length}개`);
  if (loaded === 0) process.exitCode = 1;
} finally {
  await db.end();
}
