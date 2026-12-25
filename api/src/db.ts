import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { Env } from "./env.js";
import { PrismaClient } from "./generated/prisma/client.js";

/** 쇼핑몰 DB. */
@Injectable()
export class Db extends PrismaClient implements OnModuleDestroy {
  constructor(env: Env) {
    super({ adapter: new PrismaPg({ connectionString: env.databaseUrl }) });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
