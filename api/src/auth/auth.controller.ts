import { Body, Controller, HttpCode, HttpException, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { Db } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { type Me, nameSchema, tasteSchema, toMe, withBody } from "../me/me.js";
import { Guests } from "../cart/guests.js";
import { checkPassword, hashPassword } from "./password.js";
import { Sessions } from "./sessions.js";

const email = z.string("이메일을 적어 주세요.").trim().toLowerCase().max(254, "이메일이 너무 길어요.").pipe(z.email("이메일 모양이 아니에요."));
const password = z.string("비밀번호를 적어 주세요.").max(100, "비밀번호는 100자까지예요.");

const signupSchema = z.object({
  email,
  password: password.min(8, "비밀번호는 8자부터예요."),
  name: nameSchema,
  taste: tasteSchema.default(null),
});
const loginSchema = z.object({ email, password });

@Controller("auth")
export class AuthController {
  constructor(
    private readonly db: Db,
    private readonly sessions: Sessions,
    private readonly guests: Guests,
  ) {}

  @Post("signup")
  async signup(@Body({ schema: signupSchema }) body: z.infer<typeof signupSchema>, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<Me> {
    const { password, ...rest } = body;
    const passwordHash = await hashPassword(password);
    const user = await this.db.user.create({ data: { ...rest, passwordHash }, include: withBody }).catch((error: unknown) => {
      // 먼저 찾아보지 않고 DB에 맡긴다. 두 번 눌러 동시에 가입해도 한 명만 생긴다.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new HttpException({ code: "EMAIL_TAKEN", message: "이미 가입한 이메일이에요." }, 409);
      }
      throw error;
    });
    await this.guests.merge(user.id, request, response);
    await this.sessions.start(user.id, response);
    return toMe(user);
  }

  @Post("login")
  @HttpCode(200)
  async login(@Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<Me> {
    const user = await this.db.user.findUnique({ where: { email: body.email }, include: withBody });
    const matches = await checkPassword(body.password, user?.passwordHash ?? null);
    if (!user || !matches) throw new HttpException({ code: "WRONG_LOGIN", message: "이메일이나 비밀번호가 맞지 않아요." }, 401);
    await this.guests.merge(user.id, request, response);
    await this.sessions.start(user.id, response);
    return toMe(user);
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.sessions.end(request, response);
  }
}
