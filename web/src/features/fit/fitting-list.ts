"use client";
import { useQuery } from "@tanstack/react-query";
import type { Product, Size } from "@/features/catalog/catalog-types";
import { findProduct } from "@/features/catalog/products";
import type { Outfit } from "@/features/shell/life-store";
import { type Choice, exampleGuest, type Member } from "@/features/shell/shop-store";
import type { Sex } from "./body";

/*
 * 서버의 3D 폴더(/photos/3d/)에 있는 목록을 읽어, 이 상품을 누구에게 어느 사이즈로 입혀 두었는지 알려 준다.
 * 목록에 옷이나 체형이 늘면 코드를 고치지 않아도 따라간다. 파일의 모양은 web/README.md에 있다.
 */
type PresetBody = { id: string; sex: Sex; heightCm: number };
type Part = "waist" | "hip" | "chest";
export type Lists = {
  bodies: PresetBody[];
  products: Record<string, { garment: string; bodies: string[] }>;
  /** 입혀 둔 옷. 이름은 "체형/옷_사이즈" */
  items: Record<string, { fit?: Partial<Record<Part, { body?: unknown }>> }>;
  skirts: { id: string; g: string[]; sizes: string[] }[];
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const areTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

/** 손으로 적는 파일이라 모양을 확인한다. 다르면 3D만 나오지 않고 상품 화면은 그대로 열린다. */
const isList = (data: unknown): data is Pick<Lists, "bodies" | "products"> => isRecord(data)
  && Array.isArray(data.bodies) && data.bodies.every((body) => isRecord(body) && typeof body.id === "string" && typeof body.sex === "string" && typeof body.heightCm === "number")
  && isRecord(data.products) && Object.values(data.products).every((made) => isRecord(made) && typeof made.garment === "string" && areTexts(made.bodies));

const read = async (name: string): Promise<unknown> => {
  const answer = await fetch(`/photos/3d/${name}`);
  return answer.ok ? answer.json().catch(() => null) : null;
};

const load = async (): Promise<Lists | null> => {
  const [list, made, setting] = await Promise.all([read("products.json"), read("out/items.json"), read("fitting.json")]);
  if (!isList(list) || !isRecord(made) || !isRecord(made.items)) return null;
  const skirts = isRecord(setting) && Array.isArray(setting.skirts) ? setting.skirts.filter((skirt) => isRecord(skirt) && typeof skirt.id === "string" && areTexts(skirt.g) && areTexts(skirt.sizes)) : [];
  return { ...list, items: made.items as Lists["items"], skirts };
};

/** 사이트의 사이즈 "M(30)"은 3D 목록에 "M"으로 적혀 있다. */
const fileSize = (size: Size, made: string[]) => [size, size.replace(/\(.*\)$/, "")].find((name) => made.includes(name));

/** 준비한 체형의 몸 둘레. 그 체형에 입혀 둔 옷에 함께 적혀 있다. 없으면 모르는 값이다. */
const girthOf = ({ items }: Lists, bodyId: string, part: Part) => {
  for (const [name, item] of Object.entries(items)) {
    const cm = item?.fit?.[part]?.body;
    if (name.startsWith(`${bodyId}/`) && typeof cm === "number") return cm;
  }
  return null;
};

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

export type Fitting = {
  body: PresetBody;
  /** 3D로 만들어 둔 옷. null이면 아직 없어서 몸만 보여 준다. sizes는 사이트의 사이즈를 3D 파일의 사이즈로 잇는다. */
  garment: { id: string; sizes: Map<Size, string> } | null;
  /** 체형을 넣지 않은 손님에게 보여 줄 몸. 화면에 선 아바타의 치수다. 체형을 넣었으면 null */
  guest: Member | null;
  /** 이 몸의 둘레를 아는 부위의 이름. guest의 나머지 부위는 예시 손님의 치수라서 핏을 말하지 않는다. */
  knownParts: string[];
};

function choose(lists: Lists, product: Product, member: Member | null): Fitting | null {
  const made = lists.products[product.id];
  const { sex, heightCm } = (member ?? exampleGuest).info;
  // 성별이 같은 체형을 먼저, 그 안에서 키가 가까운 체형을 먼저 둔다.
  const near = lists.bodies.toSorted((a, b) => Number(b.sex === sex) - Number(a.sex === sex) || Math.abs(a.heightCm - heightCm) - Math.abs(b.heightCm - heightCm));
  // 체형을 넣은 손님에게 다른 성별의 몸을 보여 주지 않는다. 체형을 모르는 손님에게는 이 옷을 입혀 둔 몸이면 누구든 보여 준다.
  const usable = member ? near.filter((body) => body.sex === sex) : near;
  const wearing = usable.find(({ id }) => sizesFor(lists, product, id).size > 0);
  const body = wearing ?? usable[0];
  if (!body) return null;
  const [waist, hip, chest] = (["waist", "hip", "chest"] as const).map((part) => girthOf(lists, body.id, part));
  return {
    body,
    garment: wearing ? { id: made.garment, sizes: sizesFor(lists, product, body.id) } : null,
    guest: member ? null : {
      ...exampleGuest, info: { ...exampleGuest.info, sex: body.sex, heightCm: body.heightCm },
      body: { ...exampleGuest.body, heightCm: body.heightCm, waistGirthCm: waist ?? exampleGuest.body.waistGirthCm, hipGirthCm: hip ?? exampleGuest.body.hipGirthCm, chestGirthCm: chest ?? exampleGuest.body.chestGirthCm },
    },
    knownParts: [waist !== null && "허리", hip !== null && "엉덩이", chest !== null && "가슴"].filter((name) => name !== false),
  };
}

export const useLists = () => useQuery({ queryKey: ["fitting-list"], queryFn: load, staleTime: Infinity, retry: false });

/** 이 손님에게 보여 줄 3D. 목록을 읽는 동안은 undefined, 서버에 3D가 없으면 null */
export function useFitting(product: Product, member: Member | null): Fitting | null | undefined {
  const { data, isPending } = useLists();
  if (isPending) return undefined;
  return data ? choose(data, product, member) : null;
}

/** 키 차이가 이보다 크면 "비슷한 체형"이라고 하지 않는다. 임시 값 (cm) */
export const SIMILAR_CM = 5;
export const isSimilar = ({ body }: Pick<Fitting, "body">, member: Member | null) => !!member && Math.abs(body.heightCm - member.info.heightCm) <= SIMILAR_CM;

/** 3D로 만든 옷 한 벌과 그 사이즈. 이름은 3D 파일의 것이다. */
export type Garment3d = { garment: string; size: string };
type Piece = { choice: Choice; product: Product };

export type Dressed = {
  body: PresetBody;
  top: Garment3d | null;
  bottom: Garment3d | null;
  shown: Piece[];
  /** 고른 옷 가운데 아바타가 입지 못한 것. together: 다른 옷과 함께는 못 입음, size: 이 사이즈만 없음(sizes는 있는 사이즈), none: 3D가 없음 */
  missing: (Piece & { why: "together" | "size" | "none"; sizes: Size[] })[];
};

/** 고른 옷을 한 몸에 함께 입힌다. 성별이 같은 체형 가운데 가장 많이 입을 수 있는 몸을, 같으면 키가 가까운 몸을 고른다. */
export function dressUp(lists: Lists, member: Member, outfit: Outfit): Dressed | null {
  const { sex, heightCm } = member.info;
  const bodies = lists.bodies.filter((body) => body.sex === sex).toSorted((a, b) => Math.abs(a.heightCm - heightCm) - Math.abs(b.heightCm - heightCm));
  // 3D 화면은 윗옷을 한 벌만 입힌다. 상의와 아우터를 같이 고르면 겉에 보이는 아우터를 입힌다.
  const pieces = (["outer", "top", "bottom"] as const).flatMap((slot) => {
    const choice = outfit[slot];
    const product = choice && findProduct(choice.productId);
    return product ? [{ choice, product, isLower: slot === "bottom" }] : [];
  });
  const plans = bodies.map((body) => {
    const made = pieces.flatMap((piece) => {
      const size = sizesFor(lists, piece.product, body.id).get(piece.choice.size);
      return size ? [{ piece, file: { garment: lists.products[piece.product.id].garment, size } }] : [];
    });
    return { body, worn: [made.find(({ piece }) => !piece.isLower), made.find(({ piece }) => piece.isLower)] as const };
  });
  const [plan] = plans.toSorted((a, b) => b.worn.filter(Boolean).length - a.worn.filter(Boolean).length);
  if (!plan) return null;
  const shown = plan.worn.flatMap((one) => (one ? [one.piece] : []));
  return {
    body: plan.body, top: plan.worn[0]?.file ?? null, bottom: plan.worn[1]?.file ?? null, shown,
    missing: pieces.filter((piece) => !shown.includes(piece)).map(({ choice, product }) => {
      const sizes = product.sizes.map(({ size }) => size).filter((size) => bodies.some((body) => sizesFor(lists, product, body.id).has(size)));
      return { choice, product, sizes, why: sizes.includes(choice.size) ? "together" : sizes.length > 0 ? "size" : "none" };
    }),
  };
}
