import { Body, Controller, Get, HttpCode, HttpException, Patch, Post, Put, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { changeAlone } from "../cart/cart.js";
import { Db } from "../db.js";
import { Env } from "../env.js";
import { type BodyProfile, type BodyProfileInput, bodySchema, saveBody, toBodyProfile } from "./body.js";
import { type PhotoInput, type PhotoQueue, photoSchema, queuePhotos, readQueue, savePhotosInTurn } from "./body-photos.js";
import { type BodyModel, findBodyModel } from "../products/models.js";
import { type Me, nameSchema, tasteSchema, toMe, withBody } from "./me.js";

const changeSchema = z.object({ name: nameSchema, taste: tasteSchema, personalized: z.boolean("personalized는 true나 false예요.") }).partial();

@Controller("me")
@UseGuards(LoginGuard)
export class MeController {
  constructor(
    private readonly db: Db,
    private readonly env: Env,
  ) {}

  @Get()
  async read(@UserId() id: string): Promise<Me> {
    return toMe(await this.db.user.findUniqueOrThrow({ where: { id }, include: withBody }));
  }

  @Patch()
  async change(@UserId() id: string, @Body({ schema: changeSchema }) data: z.infer<typeof changeSchema>): Promise<Me> {
    return toMe(await this.db.user.update({ where: { id }, data, include: withBody }));
  }

  /** 손님과 비슷한 체형의 3D 몸 */
  @Get("body/model")
  async bodyModel(@UserId() id: string): Promise<BodyModel> {
    const { bodyProfile, measurements } = await this.db.user.findUniqueOrThrow({ where: { id }, select: { bodyProfile: true, measurements: true } });
    if (!bodyProfile) throw new HttpException({ code: "BODY_REQUIRED", message: "체형을 먼저 넣어 주세요." }, 409);
    const model = await findBodyModel(this.env.modelsFile, toBodyProfile(bodyProfile, measurements));
    if (!model) throw new HttpException({ code: "MODEL_NOT_FOUND", message: "아직 3D로 만들지 않은 체형이에요." }, 404);
    return model;
  }

  @Put("body")
  saveBody(@UserId() id: string, @Body({ schema: bodySchema }) input: BodyProfileInput): Promise<BodyProfile> {
    return changeAlone(this.db, { userId: id }, async (tx) => {
      await saveBody(tx, id, input);
      const { bodyProfile, measurements } = await tx.user.findUniqueOrThrow({ where: { id }, include: withBody });
      return toBodyProfile(bodyProfile!, measurements);
    });
  }

  @Post("body/photos")
  @HttpCode(200)
  saveBodyPhotos(@UserId() id: string, @Body({ schema: photoSchema }) input: PhotoInput, @Res({ passthrough: true }) response: Response): Promise<BodyProfile> {
    return savePhotosInTurn(this.db, this.env, id, input, response);
  }

  /** 줄에 넣고 바로 답한다. */
  @Post("body/photos/queue")
  @HttpCode(202)
  queueBodyPhotos(@UserId() id: string, @Body({ schema: photoSchema }) input: PhotoInput): Promise<PhotoQueue> {
    return queuePhotos(this.db, this.env, id, input);
  }

  @Get("body/photos/queue")
  readBodyPhotoQueue(@UserId() id: string): PhotoQueue {
    return readQueue(id);
  }
}
