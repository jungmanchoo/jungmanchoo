import { Controller, Get } from "@nestjs/common";
import { Db } from "../db.js";
import type { Page } from "../page.js";

type RepairShop = { id: string; name: string; stars: number; days: number; extra: number };

@Controller("repair-shops")
export class RepairShopsController {
  constructor(private readonly db: Db) {}

  /** 몇 곳뿐이라 나누지 않고 한 번에 다 준다. */
  @Get()
  async list(): Promise<Page<RepairShop>> {
    const rows = await this.db.repairShop.findMany({ orderBy: { id: "asc" } });
    return { items: rows.map(({ id, name, stars, days, extraPrice }) => ({ id, name, stars, days, extra: extraPrice })), nextCursor: null, total: rows.length };
  }
}
