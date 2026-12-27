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
    // 요청이 몰려 연결 10개가 모두 쓰이면 기본값(2초)으로는 트랜잭션이 500으로 끝난다. 조금 늦더라도 답하게 더 기다린다.
    super({ adapter: new PrismaPg({ connectionString: env.databaseUrl }), transactionOptions: { maxWait: 10_000 } });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
