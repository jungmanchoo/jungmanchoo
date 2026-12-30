"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import type { BodyPart } from "@/api/contract";
import { useBodyModel, useMeasureBody, useProductList, useSaveBody } from "@/api/queries";
import { type BasicInfo, type Body, type FitPreference, guessesGirth, stepCm } from "@/features/fit/body";
import type { GarmentKind } from "@/features/catalog/catalog-types";
import { kindNames, kinds } from "@/features/catalog/listing";
import { ProductRow } from "@/features/catalog/product-card";
import { isForSex } from "@/features/catalog/products";
import { sampleProducts } from "@/features/catalog/sample-products";
import { type BodyType, bodyTypeOf } from "@/features/fit/body-type";
import { bestFit, preferenceNames } from "@/features/fit/fit-rules";
import { isNear } from "@/features/fit/body-gap";
import { WornView } from "@/features/fit/worn-view";
import { bestChoice, MemberOnly, Page, Part, Worn } from "@/features/shell/parts";
import type { Member } from "@/features/shell/shop-store";
import { NoRealInfo } from "@/features/shell/no-real-info";
import { Button, ButtonLink, Choices } from "@/features/shell/ui";
import { type BodyDraft, BodyFields, bodyFrom, draftOf, infoOf } from "./body-fields";
import { BodyPhotos } from "./body-photos";
import { BodyTypeBar } from "./body-type-bar";

const parts: { key: BodyPart; label: string }[] = [{ key: "shoulderCm", label: "어깨너비" }, { key: "chestGirthCm", label: "가슴둘레" }, { key: "waistGirthCm", label: "허리둘레" }, { key: "hipGirthCm", label: "엉덩이둘레" }, { key: "inseamCm", label: "다리 안쪽 길이" }];
const sameInfo = (a: BasicInfo, b: BasicInfo) => a.sex === b.sex && a.heightCm === b.heightCm && a.weightKg === b.weightKg && a.age === b.age;

/** 위에 나온 체형과 어긋나지 않게 체형마다 하나씩 둔 문장 */
const lineStrengths: Record<BodyType, string> = {
  A: "골반 선이 부드러워서 일자 바지가 멋스럽게 떨어져요.",
  X: "허리선이 또렷해서 허리에 맞춘 옷이 돋보여요.",
  H: "선이 곧아서 일자로 떨어지는 옷이 깔끔해요.",
  O: "선이 부드러워서 품이 넉넉한 옷이 멋스럽게 어울려요.",
  V: "위로 넓어지는 선이라 상의 모양이 잘 살아요.",
};

/** 몸의 비율로 잘 어울리는 점만 말한다. 부족하다는 말은 하지 않는다. 3D 체형이 없으면 막대가 "사이예요"일 수도 있어서 한쪽 체형으로 말하지 않는다. */
const strengths = ({ shoulderCm, hipGirthCm, inseamCm, heightCm }: Body, shown?: BodyType) => [
  shoulderCm * 2 > hipGirthCm * 0.8 ? "어깨선이 곧아서 재킷 모양이 잘 살아요." : "어깨선이 부드러워서 니트가 자연스럽게 떨어져요.",
  shown ? lineStrengths[shown] : "여러 모양의 옷이 두루 잘 어울려요.",
  inseamCm / heightCm > 0.44 ? "다리 선이 길어서 와이드 바지도 멋지게 어울려요." : "발목이 보이는 길이가 산뜻해요.",
];

/** 넓은 화면에서는 오른쪽 칸의 높이만큼 아바타를 크게 보여 준다. 치수를 고칠 때는 오른쪽이 길어져서 위의 max-h까지만 커진다. */
const avatarBox = "h-[clamp(380px,62vh,620px)] w-full rounded-2xl bg-sunlight py-4 md:h-auto md:min-h-0 md:flex-[1_1_0]";

function Report({ member: saved }: { member: Member }) {
  const saveBody = useSaveBody();
  const savePreference = useSaveBody();
  const measureBody = useMeasureBody();
  const bodyModel = useBodyModel();
  const [angle, setAngle] = useState(0);
  // 고치는 중인 치수. 저장을 눌러야 회원 정보에 들어간다.
  const [draft, setDraft] = useState<Pick<Member, "info" | "body" | "measuredParts" | "photoParts"> | null>(null);
  const [basics, setBasics] = useState<BodyDraft>(() => draftOf(saved.info));
  const [tried, setTried] = useState(false);
  const editing = draft !== null;
  // 좋아하는 핏은 누르는 즉시 바꿔 보여 주고, 저장하지 못하면 저절로 돌아온다.
  const member = { ...saved, ...draft, ...(savePreference.isPending && savePreference.variables) };
  const { body, preference, info, measuredParts = [], photoParts = [] } = member;
  const savedPhotoParts = saved.photoParts ?? [];
  const sourceOf = (part: BodyPart) => (measuredParts.includes(part) ? "직접 잰 값" : photoParts.includes(part) ? "사진으로 잰 값" : "짐작한 값");
  // 다섯 치수가 모두 짐작한 값이면 줄마다 되풀이하지 않고 위에 한 번만 적는다.
  const allGuessed = !editing && parts.every(({ key }) => !measuredParts.includes(key) && !photoParts.includes(key));
  const guessed = guessesGirth(member);
  const adjust = (part: BodyPart, by: 1 | -1) => setDraft({ info, body: { ...body, [part]: stepCm(body[part], by) }, measuredParts: [...new Set([...measuredParts, part])], photoParts });
  const startEditing = () => { setBasics(draftOf(info)); setTried(false); setDraft({ info, body, measuredParts, photoParts }); };
  /** 네 칸이 모두 맞을 때마다 짐작한 치수와 아바타를 새로 맞춘다. 저장된 값과 같으면 사진으로 잰 치수를 되살린다. */
  const changeBasics = (next: BodyDraft) => {
    setBasics(next);
    const nextInfo = infoOf(next);
    if (!nextInfo) return;
    const guessed = bodyFrom(nextInfo, body, measuredParts);
    if (!sameInfo(nextInfo, saved.info)) {
      setDraft({ info: nextInfo, body: guessed, measuredParts, photoParts: [] });
      return;
    }
    const restored = { ...guessed };
    for (const part of savedPhotoParts) if (!measuredParts.includes(part)) restored[part] = saved.body[part];
    setDraft({ info: nextInfo, body: restored, measuredParts, photoParts: savedPhotoParts });
  };
  const save = () => {
    setTried(true);
    if (draft && infoOf(basics)) saveBody.mutate(draft, { onSuccess: () => setDraft(null) });
  };
  const sizeOf = (kind: GarmentKind) => {
    const sizes = sampleProducts.filter((product) => product.kind === kind).map((product) => bestFit(body, product, preference)).filter(({ wearable }) => wearable).map(({ garment }) => garment.size);
    return sizes.sort((a, b) => sizes.filter((size) => size === b).length - sizes.filter((size) => size === a).length)[0] ?? "없음";
  };
  const products = useProductList({ sort: "popular", gender: info.sex, limit: 50 }).data?.items ?? [];
  const wearable = products.filter((product) => isForSex(product, info.sex) && bestFit(body, product, preference).wearable);
  // 한 브랜드만 몰리지 않게 브랜드마다 한 벌씩 먼저 보여 준다.
  const fitting = wearable.filter((product, index) => wearable.findIndex(({ brand }) => brand === product.brand) === index).slice(0, 8);
  // 몸과 기본옷이 든 파일은 옷 파일 자리에 넣고 몸 파일 주소는 비운다. WornView는 파일 하나만 받을 수 있다.
  const body3d = bodyModel.data && { status: "ready" as const, reason: null, presetId: bodyModel.data.presetId, presetBody: bodyModel.data.presetBody, files: { bodyUrl: null, garmentUrl: bodyModel.data.bodyUrl, pressureUrl: null } };
  // 가장 가까운 몸을 보여 주므로, 키나 둘레가 많이 다르면 비슷하다고 하지 않는다.
  const preset = bodyModel.data?.presetBody;
  const similar = !!preset && isNear({ heightCm: preset.heightCm, girths: { waist: preset.waistGirthCm, hip: preset.hipGirthCm, chest: preset.chestGirthCm } }, saved);
  const shownType = bodyModel.data ? bodyTypeOf(saved.info.sex, bodyModel.data.presetBody).nearest : undefined;
  return (
    <Page title={`${member.name} 님의 체형 리포트`} back={{ href: "/me", label: "마이페이지" }}>
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="flex min-w-0 flex-col md:max-h-[860px]">
          <WornView model={body3d} label={similar ? "나와 비슷한 체형의 3D 몸" : "3D 아바타"} angle={angle} onTurn={(by) => setAngle((now) => now + by)} spins
            className={avatarBox} captioned={false}
            instead={<Worn body={body} outfit={{ top: bestChoice(member, "knit"), bottom: bestChoice(member, "slacks") }} label="내 아바타" className={avatarBox} />} />
        </div>
        <div>
          <div className="mb-6"><BodyTypeBar sex={info.sex} body={body} guessed={guessed} shown={shownType} waiting={bodyModel.isPending} /></div>
          {/* 3D 체형을 기다리는 동안에는 막대처럼 숨겨서 문장이 바뀌어 보이지 않게 한다. */}
          <ul className={`grid gap-2 text-lg ${bodyModel.isPending ? "invisible" : ""}`}>{strengths(body, shownType).map((text) => <li key={text} className="flex items-start gap-3"><Check size={22} className="mt-1 shrink-0" />{text}</li>)}</ul>
          <dl className="mt-6 grid grid-cols-4 gap-2 text-center">{kinds.map((kind) => <div key={kind} className="rounded-xl bg-stone-100 py-3"><dt>{kindNames[kind]}</dt><dd className="text-2xl font-black">{sizeOf(kind)}</dd></div>)}</dl>
          <div className="mt-6"><Choices legend="좋아하는 핏" value={preference} onChange={(value) => savePreference.mutate({ preference: value })} options={(Object.keys(preferenceNames) as FitPreference[]).map((value) => ({ value, label: preferenceNames[value] }))} />{savePreference.error && <p role="alert" className="error">바꾸지 못했어요. {savePreference.error.message}</p>}</div>
          {/* 칸에서 Enter를 눌러도 저장한다. */}
          <form noValidate onSubmit={(event) => { event.preventDefault(); if (editing && !saveBody.isPending) save(); }}>
            <div className="mt-6 flex items-center justify-between"><h2 className="text-xl font-black">내 치수</h2>{editing
              ? <div className="flex gap-2"><Button tone="line" className="!min-h-11" disabled={saveBody.isPending} onClick={() => { saveBody.reset(); setDraft(null); }}>취소</Button><Button type="submit" className="!min-h-11" disabled={saveBody.isPending}>저장</Button></div>
              : <button type="button" onClick={startEditing} disabled={measureBody.isPending} className="min-h-11 font-bold underline underline-offset-4 disabled:cursor-not-allowed disabled:text-stone-400 disabled:no-underline">수정</button>}</div>
            {saveBody.error && <p role="alert" className="error mb-3">저장하지 못했어요. {saveBody.error.message}</p>}
            {/* 저장하는 동안 적은 값은 사라지므로 칸을 막는다. */}
            <fieldset disabled={saveBody.isPending} className="min-w-0 disabled:opacity-60">
              {editing && <div className="my-5 grid gap-5"><NoRealInfo>실제 키와 몸무게는</NoRealInfo><BodyFields value={basics} showErrors={tried} onChange={changeBasics} />{savedPhotoParts.length > 0 && !sameInfo(info, saved.info) && <p className="rounded-xl bg-sunlight px-4 py-3 font-bold">키, 몸무게, 나이, 성별을 바꾸면 사진으로 잰 치수가 지워져요. 저장한 뒤 사진을 다시 재 주세요.</p>}<p className="text-stone-700">짐작한 치수는 키와 몸무게에 맞춰 바뀌고, 직접 잰 치수는 그대로 있어요.</p></div>}
              {allGuessed && <p className="mb-3 text-stone-700">키와 몸무게로 짐작한 치수예요.</p>}
              <dl className="divide-y divide-stone-200 border-y border-stone-200">
                {!editing && <div className="flex min-h-12 items-center justify-between"><dt>키, 몸무게</dt><dd className="font-bold">{info.heightCm}cm, {info.weightKg}kg</dd></div>}
                {parts.map(({ key, label }) => <div key={key} className="flex min-h-12 items-center justify-between"><dt>{label}{!allGuessed && <span className="ml-2 text-[15px] text-stone-600">{sourceOf(key)}</span>}{editing && key === "shoulderCm" && <span className="block text-[15px] text-stone-600">양쪽 어깨뼈 끝 사이를 곧게 잰 길이</span>}</dt><dd className="flex items-center gap-2">{editing && <button type="button" aria-label={`${label} 줄이기`} className="stepper" onClick={() => adjust(key, -1)}>−</button>}<b className={`w-16 tabular-nums ${editing ? "text-center" : "text-right"}`}>{body[key]}cm</b>{editing && <button type="button" aria-label={`${label} 늘리기`} className="stepper" onClick={() => adjust(key, 1)}>+</button>}</dd></div>)}
              </dl>
            </fieldset>
          </form>
        </div>
      </div>
      <Part title="사진으로 더 정확하게">
        <BodyPhotos measure={measureBody} editing={editing} />
      </Part>
      {fitting.length > 0 && <Part title="지금 바로 맞는 옷"><ProductRow products={fitting} /></Part>}
      <div className="mt-8 flex justify-end"><ButtonLink href={`/list/all?fit=only&gender=${info.sex}`}>내 몸에 맞는 옷 보기</ButtonLink></div>
    </Page>
  );
}
export const ReportPage = () => <MemberOnly needsBody path="/report">{(member) => <Report member={member} />}</MemberOnly>;
