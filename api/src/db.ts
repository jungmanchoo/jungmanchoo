import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { Env } from "./env.js";
import { type Prisma, PrismaClient } from "./generated/prisma/client.js";

/** Db나, 여러 일을 하나로 묶은 트랜잭션. 둘 다 같은 방법으로 읽고 쓴다. */
export type Connection = Prisma.TransactionClient;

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
