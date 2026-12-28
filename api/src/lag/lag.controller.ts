import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { z } from "zod";
import { Db } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { textSchema } from "../page.js";

/** 재는 값과 단위. ms는 1000분의 1초, pct는 %, hz와 fps는 1초에 몇 번 */
const NUMBERS = [
  "fps", "broken_pct", "cloth_ms", "late_ms", "e2e_ms", "e2e_p95_ms", "camera_ms", "pose_ms", "pose_hz", "hand_pct", "hand_ms",
  "err_cm", "elbow_cm", "knee_cm", "ankle_cm", "shake_cm", "lbs_ms", "pbd_ms", "draw_ms",
] as const;
type Numbers = Record<(typeof NUMBERS)[number], number | null>;

const MODES = ["avatar", "webcam", "compare"] as const;
/** 아주 큰 수가 하나라도 남으면 평균을 낼 때 넘쳐서 GET이 계속 실패한다. late_ms는 음수일 수 있다. */
const measured = z.number().min(-1e6).max(1e6).nullish();
const name = () => textSchema().trim().min(1).max(40);
/** 입지 않은 옷은 화면이 빈 글자로 보낸다. */
const garment = textSchema().trim().max(40).optional().transform((text) => text || null);
const rowSchema = z.object({ motion: name(), ...Object.fromEntries(NUMBERS.map((key) => [key, measured])) });
const lagSchema = z.object({ run: name(), mode: z.enum(MODES), version: name(), top: garment, pants: garment, rows: z.array(rowSchema).min(1).max(30) });

type Average = Numbers & { mode: string; version: string; motion: string; n: number };
type Last = Numbers & { version: string; motion: string };

/** 3D 피팅룸이 잰 지연 시간. 숫자만 받고 영상, 몸 치수, 누가 쟀는지는 받지 않는다. docs/api.md 3번 */
@Controller("lag")
export class LagController {
  constructor(private readonly db: Db) {}

  /** 같은 run을 다시 보내면 새로 적지 않는다. 화면은 답을 못 받으면 다시 보낸다. */
  @Post()
  @HttpCode(204)
  async add(@Body({ schema: lagSchema }) { rows, ...run }: z.output<typeof lagSchema>) {
    await this.db.lagRecord.createMany({
      data: rows.map(({ motion, ...row }) => ({ ...run, motion, numbers: Object.fromEntries(NUMBERS.map((key) => [key, (row as Partial<Numbers>)[key] ?? null])) })),
      skipDuplicates: true,
    });
  }

  /** 버전과 동작마다 평균, 그리고 방식마다 마지막에 잰 것. 화면의 지연 측정 창이 그대로 쓴다. */
  @Get()
  async summary(): Promise<{ avg: Average[]; last: Record<(typeof MODES)[number], Last[]> }> {
    const averages = Prisma.join(NUMBERS.map((key) => Prisma.sql`avg((numbers->>${key}::text)::float8) AS ${Prisma.raw(`"${key}"`)}`));
    const avg = await this.db.$queryRaw<Average[]>`
      SELECT mode, version, motion, count(*)::int AS n, ${averages} FROM lag_records
      GROUP BY mode, version, motion ORDER BY min(created_at), motion`;
    const last = async (mode: string): Promise<Last[]> => {
      const latest = await this.db.lagRecord.findFirst({ where: { mode }, orderBy: { id: "desc" }, select: { run: true } });
      if (!latest) return [];
      const rows = await this.db.lagRecord.findMany({ where: { mode, run: latest.run }, orderBy: { id: "asc" } });
      return rows.map(({ version, motion, numbers }) => ({ version, motion, ...(numbers as Numbers) }));
    };
    return { avg, last: { avatar: await last("avatar"), webcam: await last("webcam"), compare: await last("compare") } };
  }
}
