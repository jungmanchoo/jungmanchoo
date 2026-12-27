import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { z } from "zod";
import { Db } from "../db.js";
import type { Page } from "../page.js";
import { matching, searchSchema } from "../products/product-query.js";

const POPULAR_COUNT = 10;
/** 한 번만 찾은 말은 순위에 넣지 않는다. */
const MIN_SEARCHES = 2;

const newSearchSchema = z.object({ q: searchSchema });

@Controller("searches")
export class SearchesController {
  constructor(private readonly db: Db) {}

  /** 손님이 찾은 말을 센다. 찾은 옷이 없는 말은 적지 않아서, 전화번호나 이름을 잘못 적어도 DB에 남지 않는다. */
  @Post()
  @HttpCode(204)
  async add(@Body({ schema: newSearchSchema }) { q }: z.infer<typeof newSearchSchema>) {
    const word = q.trim().replace(/\s+/g, " ").toLowerCase();
    // 한 글자는 거의 모든 옷에 들어 있어서 순위에 뜻이 없다.
    if ([...word].length < 2) return;
    // 검색은 띄어 쓴 조각을 따로 찾아서, 한 글자씩 띄어 쓴 욕도 옷이 나올 수 있다. 그런 말은 옷에 그대로 적혀 있을 때만 센다. "롱 코트"는 남는다.
    const phrase = word.split(" ").some((part) => [...part].length < 2) ? word : undefined;
    const [{ found }] = await this.db.$queryRaw<[{ found: boolean }]>`SELECT EXISTS (${matching({ q: word, sort: "new", phrase })}) AS found`;
    if (!found) return;
    const hour = new Date();
    hour.setUTCMinutes(0, 0, 0);
    await this.db.searchCount.upsert({ where: { hour_word: { hour, word } }, update: { count: { increment: 1 } }, create: { hour, word } });
  }

  /** 최근 7일 동안 많이 찾은 말. 수가 같으면 나중에 찾은 말이 먼저 나온다. */
  @Get("popular")
  async popular(): Promise<Page<string>> {
    const rows = await this.db.$queryRaw<{ word: string }[]>`
      SELECT word FROM search_counts WHERE hour > now() - interval '7 days'
      GROUP BY word HAVING sum(count) >= ${MIN_SEARCHES} ORDER BY sum(count) DESC, max(hour) DESC, word LIMIT ${POPULAR_COUNT}`;
    return { items: rows.map(({ word }) => word), nextCursor: null, total: rows.length };
  }
}
