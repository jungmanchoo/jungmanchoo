import { existsSync, readFileSync } from "node:fs";
import pg from "pg";
import { readDataEnv } from "../env.js";
import type { Garment } from "../garment.js";
import { makeEmbed } from "../llm.js";
import { readCrawl, readPhotos } from "./from-crawl.js";
import { load } from "./load.js";

const usage = "쓰는 법: node dist/garments/load-main.js sample | <crawl.db> [<사진 보고 채운 값.json>]";
const [source, photoFile, ...extra] = process.argv.slice(2);
if (!source || extra.length > 0 || (source === "sample" && photoFile)) throw new Error(usage);
if (source !== "sample" && !existsSync(source)) throw new Error(`${source} 파일이 없습니다. ${usage}`);

if (existsSync(".env")) process.loadEnvFile();
const { databaseUrl, embed } = readDataEnv(process.env);
const garments: Garment[] = source === "sample"
  ? JSON.parse(readFileSync(new URL("../../data/samples.json", import.meta.url), "utf8"))
  : readCrawl(source, photoFile ? readPhotos(JSON.parse(readFileSync(photoFile, "utf8"))) : {});
if (!embed) console.log("EMBED_API_KEY가 없어 뜻 숫자 없이 넣습니다.");

const db = new pg.Client({ connectionString: databaseUrl });
await db.connect();
try {
  const { loaded, rejected } = await load(db, embed ? makeEmbed(embed) : null, garments);
  for (const { id, reason } of rejected) console.log(`뺌 ${id}: ${reason}`);
  console.log(`넣은 옷 ${loaded}벌, 뺀 옷 ${rejected.length}벌`);
  if (loaded === 0) process.exitCode = 1;
} finally {
  await db.end();
}
