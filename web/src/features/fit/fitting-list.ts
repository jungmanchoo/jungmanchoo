"use client";
import { useQueries, useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/api/client";
import type { Garment, Product, Size } from "@/features/catalog/catalog-types";
import { exampleGuest, type Member } from "@/features/shell/shop-store";
import type { Sex } from "./body";
import { farFrom, girthsOf, type Girths, isNear, type Part } from "./body-gap";

/*
 * 서버의 3D 폴더(/photos/3d/)에 있는 목록을 읽어, 이 상품을 누구에게 어느 사이즈로 입혀 두었는지 알려 준다.
 * 목록에 옷이나 체형이 늘면 코드를 고치지 않아도 따라간다. 파일의 모양은 web/README.md에 있다.
 */
/** girths는 이 체형에 입혀 둔 옷에 적힌 몸 둘레(cm). 적힌 옷이 없는 부위는 빠져 있다. */
export type PresetBody = { id: string; sex: Sex; heightCm: number; girths: Girths };
export type Lists = {
  bodies: PresetBody[];
  products: Record<string, { garment: string; bodies: string[] }>;
  /** 입혀 둔 옷. 이름은 "체형/옷_사이즈" */
  items: Record<string, { fit?: Partial<Record<Part, { body?: unknown; ease?: unknown }>> }>;
  skirts: { id: string; g: string[]; sizes: string[] }[];
  /** 3D 옷의 종류. 예: "top", "pants" */
  kinds: Record<string, unknown>;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const areTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

/** 손으로 적는 파일이라 모양을 확인한다. 다르면 3D만 나오지 않고 상품 화면은 그대로 열린다. */
const isList = (data: unknown): data is { bodies: Omit<PresetBody, "girths">[]; products: Lists["products"] } => isRecord(data)
  && Array.isArray(data.bodies) && data.bodies.every((body) => isRecord(body) && typeof body.id === "string" && typeof body.sex === "string" && typeof body.heightCm === "number")
  && isRecord(data.products) && Object.values(data.products).every((made) => isRecord(made) && typeof made.garment === "string" && areTexts(made.bodies));

/** 옷을 더하면 세 파일이 함께 바뀐다. 브라우저가 하나만 예전 것을 쓰면 다른 체형이 나와서 매번 새것인지 묻는다. */
const read = async (name: string): Promise<unknown> => {
  const answer = await fetch(`/photos/3d/${name}`, { cache: "no-cache" });
  return answer.ok ? answer.json().catch(() => null) : null;
};

const load = async (): Promise<Lists | null> => {
  const [list, made, setting] = await Promise.all([read("products.json"), read("out/items.json"), read("fitting.json")]);
  if (!isList(list) || !isRecord(made) || !isRecord(made.items)) return null;
  const skirts = [isRecord(setting) ? setting.skirts : null, made.skirts].flatMap((list) => Array.isArray(list) ? list : []).filter((skirt) => isRecord(skirt) && typeof skirt.id === "string" && areTexts(skirt.g) && areTexts(skirt.sizes));
  const kinds = Object.fromEntries((Array.isArray(made.products) ? made.products : []).filter(isRecord).map(({ id, kind }) => [String(id), kind]));
  const items = made.items as Lists["items"];
  return { ...list, bodies: list.bodies.map((body) => ({ ...body, girths: girthsOf(items, body.id) })), items, skirts, kinds };
};

/** 사이트의 사이즈 "M(30)"은 3D 목록에 "M"으로 적혀 있다. */
const fileSize = (size: Size, made: string[]) => [size, size.replace(/\(.*\)$/, "")].find((name) => made.includes(name));

/** 이 체형에 입혀 둔 사이즈. 사이트의 사이즈를 3D 파일의 사이즈로 잇는다. 없으면 비어 있다. */
const sizesFor = (lists: Lists, product: Product, bodyId: string) => {
  const made = lists.products[product.id];
  if (!made?.bodies.includes(bodyId)) return new Map<Size, string>();
  const start = `${bodyId}/${made.garment}_`;
  const files = [
    ...Object.keys(lists.items).filter((name) => name.startsWith(start)).map((name) => name.slice(start.length)),
    ...lists.skirts.filter(({ id, g }) => id === made.garment && g.includes(bodyId)).flatMap(({ sizes }) => sizes),
  ];
  return new Map(product.sizes.flatMap(({ size }) => { const file = fileSize(size, files); return file ? [[size, file] as const] : []; }));
};

/** 이 몸보다 작아서 입히지 못하는 부위. 5mm까지는 맞는 것으로 본다. 작지 않은데 3D가 없으면 null */
const smallPart = (lists: Lists, garment: Garment, bodyId: string, file: string): { label: string; cm: number } | null => {
  // 허리를 재는 높이는 옷마다 달라서, 같은 옷의 다른 사이즈에 적힌 몸 둘레를 쓴다.
  const fit = Object.entries(lists.items).find(([name, item]) => name.startsWith(`${bodyId}/${file}_`) && item?.fit)?.[1]?.fit;
  const parts: [string, number | null, Part][] = garment.kind === "pants" || garment.kind === "skirt"
    ? [["허리", garment.waistFlatCm, "waist"], ["엉덩이", garment.hipFlatCm, "hip"]]
    : garment.kind === "dress" ? [] : [["가슴", garment.chestFlatCm, "chest"]];
  for (const [label, flatCm, part] of parts) {
    const bodyCm = fit?.[part]?.body;
    if (flatCm !== null && typeof bodyCm === "number" && bodyCm - flatCm * 2 > 0.5) return { label, cm: Math.max(1, Math.round(bodyCm - flatCm * 2)) };
  }
  return null;
};

export type Fitting = {
  body: PresetBody;
  /** 3D로 만들어 둔 옷. null이면 아직 없어서 몸만 보여 준다. sizes는 사이트의 사이즈를 3D 파일의 사이즈로 잇는다. */
  garment: { id: string; sizes: Map<Size, string>; /** 이 몸에는 작아서 입히지 못한 사이즈와 그 부위 */ tooSmall: Map<Size, { label: string; cm: number }> } | null;
  /** 체형을 넣지 않은 손님에게 보여 줄 몸. 화면에 선 아바타의 치수다. 체형을 넣었으면 null */
  guest: Member | null;
  /** 이 몸의 둘레를 아는 부위의 이름. guest의 나머지 부위는 예시 손님의 치수라서 핏을 말하지 않는다. */
  knownParts: string[];
};

function choose(lists: Lists, product: Product, member: Member | null): Fitting | null {
  const made = lists.products[product.id];
  const like = member ?? exampleGuest, { sex } = like.info;
  // 성별이 같은 체형을 먼저, 그 안에서 키와 둘레가 가까운 체형을 먼저 둔다.
  const near = lists.bodies.toSorted((a, b) => Number(b.sex === sex) - Number(a.sex === sex) || farFrom(a, like) - farFrom(b, like));
  // 체형을 넣은 손님에게 다른 성별의 몸을 보여 주지 않는다. 체형을 모르는 손님에게는 이 옷을 입혀 둔 몸이면 누구든 보여 준다.
  const usable = member ? near.filter((body) => body.sex === sex) : near;
  const wearing = usable.find(({ id }) => sizesFor(lists, product, id).size > 0);
  const body = wearing ?? usable[0];
  if (!body) return null;
  const { waist, hip, chest } = body.girths;
  return {
    body,
    garment: wearing ? {
      id: made.garment, sizes: sizesFor(lists, product, body.id),
      tooSmall: new Map(product.sizes.flatMap((garment) => { const small = smallPart(lists, garment, body.id, made.garment); return small ? [[garment.size, small] as const] : []; })),
    } : null,
    guest: member ? null : {
      ...exampleGuest, info: { ...exampleGuest.info, sex: body.sex, heightCm: body.heightCm },
      body: { ...exampleGuest.body, heightCm: body.heightCm, waistGirthCm: waist ?? exampleGuest.body.waistGirthCm, hipGirthCm: hip ?? exampleGuest.body.hipGirthCm, chestGirthCm: chest ?? exampleGuest.body.chestGirthCm },
    },
    knownParts: [waist !== undefined && "허리", hip !== undefined && "엉덩이", chest !== undefined && "가슴"].filter((name) => name !== false),
  };
}

/** 사이즈를 고르면 그 옷을 손님의 몸에 입히기 시작한다. 다 되면 저절로 나오게 3분(임시 값) 동안만 목록을 5초마다 다시 읽는다. */
let waitsUntil = 0;
export const waitFor3d = () => { waitsUntil = Date.now() + 180_000; };
const useLists = () => useQuery({ queryKey: ["fitting-list"], queryFn: load, staleTime: Infinity, retry: false, refetchInterval: () => (Date.now() < waitsUntil ? 5000 : false) });

/** 이 손님에게 보여 줄 3D. 목록을 읽는 동안은 undefined, 서버에 3D가 없으면 null */
export function useFitting(product: Product, member: Member | null): Fitting | null | undefined {
  const { data, isPending } = useLists();
  if (isPending) return undefined;
  return data ? choose(data, product, member) : null;
}

/** 비교 화면의 아바타 한 몸. sizes는 사이트의 사이즈를 3D 파일의 사이즈로 잇고, basis는 숫자가 누구 기준인지 적는 말이다. 예: "허리 76cm" */
export function useAvatar(product: Product | undefined, bodyId: string) {
  const { data: lists } = useLists();
  const body = lists?.bodies.find(({ id }) => id === bodyId);
  if (!lists || !product || !body) return null;
  const isBottom = product.kind === "pants" || product.kind === "skirt";
  const cm = body.girths[isBottom ? "waist" : "chest"];
  return { sizes: sizesFor(lists, product, bodyId), basis: cm === undefined ? `키 ${body.heightCm}cm` : `${isBottom ? "허리" : "가슴"} ${Math.round(cm)}cm` };
}

export type Wearable = { product: Product; fitting: Fitting & { garment: NonNullable<Fitting["garment"]> } };

/** 이 손님의 체형에 3D로 입혀 볼 수 있는 옷인지 */
export const canWear3d = (lists: Lists, product: Product, member: Member) => lists.bodies.some((body) => body.sex === member.info.sex && sizesFor(lists, product, body.id).size > 0);

/** 3D로 만들어 둔 옷 가운데 이 손님의 체형에 입혀 볼 수 있는 옷 모두. hasLists가 false면 서버에 3D가 없다. enabled가 false인 동안은 상품을 받지 않고 기다린다. */
export function useWearables(member: Member | null, enabled = true) {
  const { data: lists, isPending } = useLists();
  const ids = lists ? Object.keys(lists.products).filter((id) => lists.products[id].bodies.some((made) => lists.bodies.some((body) => body.id === made && (!member || body.sex === member.info.sex)))) : [];
  const answers = useQueries({ queries: ids.map((id) => ({ queryKey: ["product", id], queryFn: () => api.product(id), enabled })) });
  const items = answers.flatMap(({ data }): Wearable[] => {
    if (!data || !lists) return [];
    const fitting = choose(lists, data.product, member);
    return fitting?.garment ? [{ product: data.product, fitting: { ...fitting, garment: fitting.garment } }] : [];
  });
  // 판매를 멈춘 옷은 서버가 404로 답한다. 이 옷은 빼고 보여 준다.
  const failed = answers.filter(({ error }) => error && !(error instanceof ApiError && error.status === 404));
  return { items, hasLists: !!lists, isPending: isPending || answers.some((answer) => answer.isPending), error: failed[0]?.error, retry: () => failed.forEach((answer) => void answer.refetch()) };
}

export const isSimilar = ({ body }: Pick<Fitting, "body">, member: Member | null) => !!member && isNear(body, member);

export { fileSize, sizesFor, useLists };
