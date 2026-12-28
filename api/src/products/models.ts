import { readFile } from "node:fs/promises";
import { z } from "zod";
import { Sex } from "../generated/prisma/enums.js";
import type { BodyProfile } from "../me/body.js";

const cm = z.number().positive();
const presetSchema = z.object({
  id: z.string().min(1),
  sex: z.enum(Sex),
  /** 이 체형을 "비슷한 체형"으로 보여 줄 손님의 키. 양쪽 끝을 포함한다. */
  forHeightCm: z.tuple([cm, cm]).refine(([from, to]) => from <= to, "forHeightCm은 작은 키를 먼저 적어야 합니다."),
  body: z.object({ heightCm: cm, shoulderCm: cm, chestGirthCm: cm, waistGirthCm: cm, hipGirthCm: cm, inseamCm: cm }),
  /** 이 체형의 몸과 기본옷이 든 GLB. 없으면 null */
  bodyUrl: z.string().min(1).nullable().default(null),
});
type Preset = z.infer<typeof presetSchema>;

/** 3D 파일의 목록(MODELS_FILE). 적는 방법은 api/README.md에 있다. */
const listSchema = z.object({
  presets: z.array(presetSchema),
  models: z.array(z.object({
    productId: z.uuid(),
    size: z.string(),
    colorName: z.string(),
    presetId: z.string(),
    /** 옷 파일에 몸이 함께 들어 있으면 null */
    bodyUrl: z.string().nullable(),
    garmentUrl: z.string().min(1),
  })),
}).superRefine(({ presets, models }, context) => {
  // 그냥 두면 3D가 없는 옷처럼 404가 나와서 잘못 적은 줄을 찾을 수 없다.
  models.forEach(({ presetId }, index) => {
    if (!presets.some(({ id }) => id === presetId)) context.addIssue({ code: "custom", path: ["models", index, "presetId"], message: `presets에 없는 체형입니다: ${presetId}` });
  });
});

/** docs/api.md 12번의 ProductModel. 미리 만들어 둔 파일만 주므로 늘 ready다. */
export type ProductModel = {
  status: "ready";
  reason: null;
  presetId: string;
  presetBody: Preset["body"];
  files: { bodyUrl: string | null; garmentUrl: string; pressureUrl: null };
};

/** docs/api.md 12번의 BodyModel. 이 체형의 몸과 기본옷이 든 파일 */
export type BodyModel = {
  presetId: string;
  presetBody: Preset["body"];
  bodyUrl: string;
};

/** 손님과 성별이 같고 키가 범위에 드는 체형 가운데, 치수의 차이를 모두 더한 값이 가장 작은 체형. 옷과 상관없이 골라야 상의와 바지의 체형이 같다. */
function presetFor({ info, body }: BodyProfile, presets: Preset[]) {
  const gap = (preset: Preset) => (Object.keys(preset.body) as (keyof Preset["body"])[]).reduce((sum, part) => sum + Math.abs(preset.body[part] - body[part]), 0);
  return presets
    .filter(({ sex, forHeightCm: [from, to] }) => sex === info.sex && from <= info.heightCm && info.heightCm <= to)
    .sort((a, b) => gap(a) - gap(b))
    .at(0);
}

/** 서버를 다시 켜지 않고 옷이나 체형을 더할 수 있게 부를 때마다 목록을 읽는다. */
async function readList(file: string) {
  if (!file) return null;
  return listSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

/** 손님과 비슷한 체형에 입힌 3D 파일. 없으면 null. */
export async function findModel(file: string, profile: BodyProfile, wanted: { productId: string; size: string; colorName: string }): Promise<ProductModel | null> {
  const list = await readList(file);
  if (!list) return null;
  const { presets, models } = list;
  const preset = presetFor(profile, presets);
  const model = preset && models.find((each) => each.presetId === preset.id && each.productId === wanted.productId && each.size === wanted.size && each.colorName === wanted.colorName);
  if (!model) return null;
  return { status: "ready", reason: null, presetId: preset.id, presetBody: preset.body, files: { bodyUrl: model.bodyUrl, garmentUrl: model.garmentUrl, pressureUrl: null } };
}

/** 손님과 비슷한 체형의 몸과 기본옷이 든 3D 파일. 없으면 null. */
export async function findBodyModel(file: string, profile: BodyProfile): Promise<BodyModel | null> {
  const list = await readList(file);
  if (!list) return null;
  const preset = presetFor(profile, list.presets);
  if (!preset?.bodyUrl) return null;
  return { presetId: preset.id, presetBody: preset.body, bodyUrl: preset.bodyUrl };
}
