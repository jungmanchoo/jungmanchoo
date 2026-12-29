"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ReactNode } from "react";
import { ApiError } from "@/api/client";
import { useSaveListing, useWriteNote } from "@/api/queries";
import { SERVER } from "@/api/server";
import { ProductPicture } from "@/features/catalog/product-card";
import type { GarmentKind, Size } from "@/features/catalog/catalog-types";
import { won } from "@/features/catalog/sample-products";
import { topic } from "@/features/fit/fit-words";
import { Button, ButtonLink, Choices } from "@/features/shell/ui";
import { changedStock, countLeft, explainRefusal, extraMeasures, findBlankRows, findOddValues, findUnreadable, genderNames, isUnknown, measures, priceOf, toCheck, toInput, toProduct } from "./draft-rules";
import { color, colorNames, findable, isFound, type MaterialKey, materials, readMaterials } from "./sample-seller-data";
import { ApprovedGate, SellerGate } from "./seller-gate";
import type { Draft } from "./seller-types";
import { useWork } from "./work-store";

const sizeOrder: Size[] = ["S", "M", "L", "XL"];
const fabrics = ["면 100%", "면과 폴리에스터", "면과 스판"];
const picture = readMaterials(["link"]);

function Material({ caption, wide, children }: { caption: string; wide?: boolean; children: ReactNode }) {
  return <figure className={wide ? "w-80 max-w-full" : "w-38"}><div className="h-44 overflow-hidden rounded-lg border-2 border-ink bg-white p-3 text-[15px] leading-relaxed">{children}</div><figcaption className="mt-1.5 font-bold">{caption}</figcaption></figure>;
}
const photo = <ProductPicture product={toProduct(picture, "")} className="size-full" />;
const materialViews: Record<MaterialKey, ReactNode> = {
  phone: <><Material caption="옷 사진">{photo}</Material><Material caption="안쪽 라벨"><b>소재</b><br />면 100%<br /><br /><b>세탁</b><br />찬물 손세탁</Material><Material wide caption="종이 사이즈표"><b>허리 / 엉덩이 / 총장 / 장수</b><br />S 35 / 49 / 98 / 10<br />M 37 / 51.5 / 100 / 10<br />L 39.0 / 54 / 102 / 10<br />검정, 베이지 같음</Material></>,
  message: <><Material caption="받은 사진">{photo}</Material><Material wide caption="거래처 메시지">일자 면바지 검정, 베이지 들어갑니다.<br />S 허리 35 엉덩이 49 총장 98<br />M 허리 37 엉덩이 51.5 총장 100<br />L 허리 39 엉덩이 54 총장 102<br />색마다 10장씩이에요.</Material></>,
  link: <><Material caption="상품 사진">{photo}</Material><Material wide caption="다른 가게에 올린 상품"><b>일자 면바지</b><br />39,000원<br />면 100%<br />S, M, L / 검정, 베이지</Material></>,
};

function Bring({ onRead }: { onRead: (draft: Draft) => void }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<MaterialKey[]>([]);
  const [isWriting, setIsWriting] = useState(false);
  if (isWriting) return <WriteStart onBack={() => setIsWriting(false)} onStart={onRead} />;
  return (
    <div className="wrap max-w-5xl pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="title">가진 자료를 그대로 넣어 주세요</h1><Button tone="line" onClick={() => setIsWriting(true)}>직접 적기</Button></div>
      <p className="mt-3 text-[17px]">어느 자료가 사진이고 사이즈표인지는 AI가 나눠요. 편한 방법 하나만 골라도 돼요.</p>
      {SERVER && <p className="mt-3 rounded-xl bg-sunlight px-4 py-3 font-bold">자료 읽기는 아직 예시 바지로만 돼요. 내 옷은 직접 적어 주세요.</p>}
      <div className="mt-7 grid gap-3 md:grid-cols-3">
        {(Object.keys(materials) as MaterialKey[]).map((key) => (
          <button key={key} type="button" aria-pressed={chosen.includes(key)} onClick={() => key === "link" && !SERVER ? router.push("/seller/import") : setChosen(chosen.includes(key) ? chosen.filter((item) => item !== key) : [...chosen, key])}
            className="rounded-2xl border-2 border-stone-300 p-5 text-left hover:border-ink aria-pressed:border-ink aria-pressed:bg-sun"><b className="block text-xl">{materials[key].title}</b>{materials[key].text}</button>
        ))}
      </div>
      <div className="mt-4 grid min-h-60 items-center rounded-2xl border-3 border-dashed border-ink bg-sunlight p-5">
        {chosen.length === 0 ? <p className="text-center text-lg font-bold">위에서 올릴 방법을 골라 주세요</p> : <div className="flex flex-wrap gap-4">{chosen.map((key) => <div key={key} className="contents">{materialViews[key]}</div>)}</div>}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <ul aria-label="AI가 찾은 것" className="flex flex-wrap gap-2">
          {chosen.length > 0 && findable.map((name) => <li key={name} className={`rounded-full border-2 px-3.5 py-0.5 font-bold ${isFound(chosen, name) ? "border-ink bg-ink text-white" : "border-stone-300 text-stone-600"}`}>{name} {isFound(chosen, name) ? "찾음" : "없음"}</li>)}
        </ul>
        <Button disabled={chosen.length === 0} onClick={() => { onRead(readMaterials(chosen)); window.scrollTo(0, 0); }}>AI가 채운 내용 보기</Button>
      </div>
    </div>
  );
}

const kindNames: Record<GarmentKind, string> = { top: "상의", outer: "아우터", pants: "바지", skirt: "스커트", dress: "원피스" };
const kindOptions = (Object.keys(kindNames) as GarmentKind[]).map((value) => ({ value, label: kindNames[value] }));

/** 자료 없이 적을 때 먼저 고르는 것. 나머지는 자료를 읽었을 때와 같은 화면에서 묻는다. */
function WriteStart({ onBack, onStart }: { onBack: () => void; onStart: (draft: Draft) => void }) {
  const [kind, setKind] = useState<GarmentKind | null>(null);
  const [colors, setColors] = useState<string[]>([]);
  const [sizes, setSizes] = useState<Size[]>([]);
  const flip = (list: string[], item: string) => (list.includes(item) ? list.filter((each) => each !== item) : [...list, item]);
  const chip = "min-h-11 min-w-12 rounded-xl border-2 border-stone-300 bg-white px-4 font-medium hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-bold aria-pressed:text-white";
  return (
    <div className="wrap max-w-3xl pt-10">
      <h1 className="title">어떤 옷인가요?</h1>
      <button type="button" onClick={onBack} className="mt-1 min-h-11 font-bold underline underline-offset-4">자료로 올리기</button>
      <div className="mt-5 grid gap-7">
        <Choices legend="종류" options={kindOptions} value={kind} onChange={setKind} />
        <fieldset><legend className="mb-2 font-bold">색</legend><div className="flex flex-wrap gap-2">{colorNames.map((name) => <button key={name} type="button" aria-pressed={colors.includes(name)} onClick={() => setColors(flip(colors, name))} className={`${chip} inline-flex items-center gap-2`}><span aria-hidden className="size-5 rounded-full border border-stone-400" style={{ background: color(name).hex }} />{name}</button>)}</div></fieldset>
        <fieldset><legend className="mb-2 font-bold">사이즈</legend><div className="flex flex-wrap gap-2">{sizeOrder.map((size) => <button key={size} type="button" aria-pressed={sizes.includes(size)} onClick={() => setSizes(flip(sizes, size))} className={chip}>{size}</button>)}</div></fieldset>
      </div>
      <div className="mt-8 flex justify-end">
        <Button disabled={!kind || colors.length === 0 || sizes.length === 0} onClick={() => {
          onStart({ id: crypto.randomUUID(), isWritten: true, name: "", kind: kind!, detail: kind === "outer" ? "jacket" : "plain", price: "", fabric: "", note: "", confirmed: [], colors: colors.map(color), rows: sizeOrder.filter((size) => sizes.includes(size)).map((size) => ({ size, values: {}, stock: colors.map(() => "") })) });
          window.scrollTo(0, 0);
        }}>다음</Button>
      </div>
    </div>
  );
}

type Answer = { text: string; before: Draft };

/** 지금 답할 질문 하나. 답하는 칸과 단추를 질문 안에 둔다. */
function Question({ draft, onAnswer }: { draft: Draft; onAnswer: (next: Draft, text: string) => void }) {
  const [text, setText] = useState("");
  const [cells, setCells] = useState<Record<string, string>>({});
  const odd = findOddValues(draft)[0];
  const blank = findBlankRows(draft)[0];
  const unreadable = findUnreadable(draft)[0];
  const amount = Number(text.replace(/\D/g, ""));
  const box = (title: string, note: string, children: ReactNode) => (
    <div className="rounded-xl border-2 border-ink bg-sunlight p-5"><h2 className="text-2xl font-black">{title}</h2>{note && <p className="mt-1">{note}</p>}<div className="mt-4 flex flex-wrap items-end justify-end gap-2">{children}</div></div>
  );
  const replaceRow = (size: Size, change: (row: Draft["rows"][number]) => Draft["rows"][number]) => ({ ...draft, rows: draft.rows.map((row) => (row.size === size ? change(row) : row)) });

  // 견줄 사이즈가 다 있어야 어느 칸이 이상한지 알 수 있어서 빈칸부터 묻는다.
  if (unreadable) {
    const { size, key, label, text: written } = unreadable;
    const put = (value: string, done: string) => onAnswer(replaceRow(size, (row) => ({ ...row, values: { ...row.values, [key]: value } })), done);
    return box(`${size} ${label}, 몇 cm인가요?`, `지금 적힌 글자("${written}")를 읽을 수 없어요. 소수는 20.5처럼 점으로 적어 주세요.`, (
      <form className="flex flex-wrap items-end justify-end gap-2" onSubmit={(event) => { event.preventDefault(); if (Number(text) > 0) put(text.trim(), `${size} ${label}, ${text.trim()}cm로 고쳤어요.`); }}>
        <label htmlFor="answer-size" className="font-bold">맞는 치수(cm)<input id="answer-size" inputMode="decimal" value={text} onChange={(event) => setText(event.target.value)} className="field mt-1 !h-12 !w-28" /></label>
        <Button tone="line" onClick={() => put("", `${size} ${label}, 모르는 것으로 두었어요.`)}>몰라요</Button><Button type="submit" disabled={!(Number(text) > 0)}>고치기</Button>
      </form>
    ));
  }
  if (blank) {
    const asksSize = !isUnknown(draft, blank.size);
    const fields = [...(asksSize ? measures[draft.kind] : []).map(({ key, label }) => ({ id: key, label: `${label}(cm)`, old: blank.values[key] ?? "" })), ...draft.colors.map(({ name }, index) => ({ id: `stock${index}`, label: `${name} 재고`, old: blank.stock[index] }))];
    const value = (id: string, old: string) => cells[id] ?? old;
    const filled = fields.every(({ id, old }) => value(id, old).trim() !== "" && (id.startsWith("stock") ? Number(value(id, old)) >= 0 : Number(value(id, old)) > 0));
    const save = (row: Draft["rows"][number]) => ({
      ...row, values: { ...row.values, ...Object.fromEntries(measures[draft.kind].map(({ key }) => [key, value(key, row.values[key] ?? "")])) }, stock: row.stock.map((old, index) => value(`stock${index}`, old)),
    });
    return box(asksSize ? `${blank.size} 치수와 재고를 알려 주세요` : `${blank.size} 재고를 알려 주세요`, asksSize ? "단면은 옷을 펴 놓고 잰 폭이에요. 둘레를 쟀으면 반으로 나눠 적어 주세요." : "", <>
      <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-5">
        {fields.map(({ id, label, old }) => <label key={id} htmlFor={`answer-${id}`} className="font-bold">{label}<input id={`answer-${id}`} inputMode="decimal" value={value(id, old)} onChange={(event) => setCells({ ...cells, [id]: id.startsWith("stock") ? event.target.value.replace(/\D/g, "") : event.target.value })} className="field mt-1 !h-12" /></label>)}
      </div>
      {draft.rows.length > 1 && <Button tone="line" onClick={() => onAnswer({ ...draft, rows: draft.rows.filter((row) => row !== blank) }, `${blank.size} 사이즈는 뺐어요.`)}>{blank.size} 빼기</Button>}
      {asksSize && <Button tone="line" onClick={() => onAnswer({ ...replaceRow(blank.size, save), unknownSizes: [...(draft.unknownSizes ?? []), blank.size] }, `${blank.size}의 빈 치수는 모르는 것으로 두었어요. 손님에게 "모름"으로 보여요.`)}>치수는 몰라요</Button>}
      <Button disabled={!filled} onClick={() => onAnswer(replaceRow(blank.size, save), asksSize ? `${blank.size} 치수와 재고를 적었어요.` : `${blank.size} 재고를 적었어요.`)}>{blank.size} 저장하기</Button>
    </>);
  }
  if (odd) {
    return box(`${odd.size} ${odd.label}, ${odd.value}cm가 맞나요?`, `${odd.nearSize} 사이즈는 ${odd.nearValue}cm예요.`, <>
      <Button tone={odd.fix === null ? "dark" : "line"} onClick={() => onAnswer({ ...draft, confirmed: [...draft.confirmed, `${odd.size}.${odd.key}`] }, `${odd.size} ${odd.label}, ${odd.value}cm로 두었어요.`)}>{odd.value}cm가 맞아요</Button>
      {odd.fix !== null
        ? <Button onClick={() => onAnswer(replaceRow(odd.size, (row) => ({ ...row, values: { ...row.values, [odd.key]: String(odd.fix) } })), `${odd.size} ${odd.label}, ${odd.fix}cm로 고쳤어요.`)}>{odd.fix}cm로 고치기</Button>
        : <form className="order-first flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); if (Number(text) > 0) onAnswer(replaceRow(odd.size, (row) => ({ ...row, values: { ...row.values, [odd.key]: text } })), `${odd.size} ${odd.label}, ${text}cm로 고쳤어요.`); }}>
            <label htmlFor="answer-size" className="font-bold">맞는 치수(cm)<input id="answer-size" inputMode="decimal" value={text} onChange={(event) => setText(event.target.value)} className="field mt-1 !h-12 !w-28" /></label><Button type="submit" tone="line" disabled={!(Number(text) > 0)}>고치기</Button>
          </form>}
    </>);
  }
  if (!draft.fabric) {
    return box("무슨 옷감인가요?", "넣은 자료에 옷감이 없었어요.", fabrics.map((fabric) => <Button key={fabric} tone="line" onClick={() => onAnswer({ ...draft, fabric }, `옷감은 ${fabric}, 이렇게 적었어요.`)}>{fabric}</Button>));
  }
  if (!draft.gender) {
    return box("누가 입는 옷인가요?", "", (["female", "male", "unisex"] as const).map((gender) => <Button key={gender} tone="line" onClick={() => onAnswer({ ...draft, gender }, gender === "unisex" ? "모두 입는 옷으로 적었어요." : `${genderNames[gender]}이 입는 옷으로 적었어요.`)}>{genderNames[gender]}</Button>));
  }
  const isPrice = !priceOf(draft);
  const ready = isPrice ? amount > 0 : text.trim() !== "";
  return box(isPrice ? "얼마에 파나요?" : "옷 이름이 무엇인가요?", isPrice ? "가격은 AI가 정하지 않아요." : "", (
    <form className="flex w-full flex-wrap items-center justify-end gap-2" onSubmit={(event) => {
      event.preventDefault();
      if (!ready) return;
      onAnswer(isPrice ? { ...draft, price: String(amount) } : { ...draft, name: text.trim() }, isPrice ? `가격은 ${won(amount)}으로 적었어요.` : `이름은 ${text.trim()}, 이렇게 적었어요.`);
    }}>
      <span className="relative min-w-44 flex-1">
        <input id="answer-text" aria-label={isPrice ? "판매가" : "옷 이름"} inputMode={isPrice ? "numeric" : "text"} placeholder={isPrice ? "39,000" : ""} value={isPrice && amount ? amount.toLocaleString("ko-KR") : isPrice ? "" : text} onChange={(event) => setText(event.target.value)} className="field pr-12" />
        {isPrice && <span className="absolute right-4 top-1/2 -translate-y-1/2">원</span>}
      </span>
      <Button type="submit" disabled={!ready}>{isPrice ? "이 가격으로 하기" : "이 이름으로 하기"}</Button>
    </form>
  ));
}

function Check({ draft, request, isFix, isSending = false, failure, onChange, onBack, onDone }: { draft: Draft; request: string | null; isFix: boolean; isSending?: boolean; failure?: ReactNode; onChange: (draft: Draft) => void; onBack: () => void; onDone: () => void }) {
  const [answers, setAnswers] = useState<Answer[]>([]);
  // 팔고 있던 옷을 스스로 고치러 왔으면 적은 내용을 펼쳐 둔다.
  const [isOpen, setIsOpen] = useState(isFix && !request);
  const left = countLeft(draft);
  const last = answers.at(-1);

  return (
    <div className="wrap max-w-5xl pt-10">
      <h1 className="title">{left > 0 ? `${left}개만 답하면 올릴 수 있어요` : isFix ? (request ? "이제 다시 보낼 수 있어요" : "바꿀 내용을 고쳐 주세요") : "이제 올릴 수 있어요"}</h1>
      {request && <p className="mt-2 text-lg">운영자가 고쳐 달라고 했어요. <b>{request.replace(/[.]$/, "")}.</b></p>}
      <button type="button" onClick={onBack} className="mt-1 min-h-11 font-bold underline underline-offset-4">{isFix ? "판매자 홈으로" : "자료 다시 고르기"}</button>
      <div className="mt-4 grid items-start gap-6 grid-cols-[minmax(0,1fr)] md:grid-cols-[260px_minmax(0,1fr)]">
        <div className="aspect-[2/1] rounded-2xl bg-[#f1efec] p-5 md:aspect-[4/5]"><ProductPicture product={{ ...toProduct(draft, ""), sizes: toProduct(draft, "").sizes.slice(0, 1) }} className="size-full" /></div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          {answers.length > 0 && (
            <ul aria-label="답한 내용">
              {answers.map((answer) => <li key={answer.text} className="flex flex-wrap items-center gap-x-3">{answer.text}{answer === last && <button type="button" className="min-h-11 font-bold underline underline-offset-4" onClick={() => { onChange(answer.before); setAnswers(answers.slice(0, -1)); }}>되돌리기</button>}</li>)}
            </ul>
          )}
          {left > 0 && <Question key={`${answers.length}-${left}`} draft={draft} onAnswer={(next, text) => { setAnswers([...answers, { text, before: draft }]); onChange(next); }} />}
          <section className="rounded-xl border-2 border-stone-300">
            <div className="flex items-center justify-between gap-4 p-5">
              <div><h2 className="text-lg font-black">{isFix || draft.isWritten ? "적은 내용" : "AI가 채운 내용"}</h2><p className="text-stone-700">{summaryOf(draft)}</p></div>
              <Button tone="line" aria-expanded={isOpen} className="shrink-0" onClick={() => setIsOpen(!isOpen)}>{isOpen ? "접기" : "모두 보기"}</Button>
            </div>
            {isOpen && <DraftFields draft={draft} onChange={(next) => { setAnswers([]); onChange(next); }} />}
          </section>
          {failure}
          <div className="flex justify-end"><Button disabled={left > 0 || isSending} onClick={onDone}>{isSending ? "보내는 중" : isFix ? "고친 옷 다시 보내기" : "올리기"}</Button></div>
        </div>
      </div>
    </div>
  );
}

function summaryOf(draft: Draft): string {
  const values = draft.rows.flatMap((row) => measures[draft.kind].filter(({ key }) => Number(row.values[key]) > 0)).length;
  const stocks = draft.rows.flatMap((row) => row.stock.filter((count) => count.trim() !== "")).length;
  return [`사이즈 ${draft.rows.length}개`, `치수 ${values}칸`, `재고 ${stocks}칸`, draft.fabric && "옷감", draft.note && "설명"].filter(Boolean).join(", ");
}

/** 좁은 표에서 "엉덩이단면"이 두 줄로 나뉠 자리를 준다. */
const inTwoLines = (label: string) => label.replace(/단면$/, " 단면");

/** 채워진 값을 모두 펼쳐 보고 고치는 곳 */
function DraftFields({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const odd = findOddValues(draft);
  const unreadable = findUnreadable(draft);
  const needed = measures[draft.kind];
  const extra = extraMeasures[draft.kind];
  const nextSize = sizeOrder.find((size) => !draft.rows.some((row) => row.size === size));
  const setValue = (size: Size, key: string, value: string) =>
    onChange({ ...draft, confirmed: draft.confirmed.filter((item) => item !== `${size}.${key}`), rows: draft.rows.map((row) => (row.size === size ? { ...row, values: { ...row.values, [key]: value } } : row)) });
  const cell = (isBad: boolean) => `h-11 w-full min-w-15 rounded-lg border-2 text-center font-medium ${isBad ? "border-alert bg-[#fdecea]" : "border-stone-400"}`;
  const valueCell = (row: Draft["rows"][number]) => ({ key, label }: { key: string; label: string }) => <td key={key} className="p-1"><input id={`v-${row.size}-${key}`} aria-label={`${row.size} ${label}`} inputMode="decimal" value={row.values[key] ?? ""} onChange={(event) => setValue(row.size, key, event.target.value)} className={cell([...odd, ...unreadable].some((item) => item.size === row.size && item.key === key) || (needed.some((item) => item.key === key) && !isUnknown(draft, row.size) && !(Number(row.values[key]) > 0)))} /></td>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 border-t-2 border-stone-300 p-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <label htmlFor="draft-name" className="font-bold">상품 이름<input id="draft-name" value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value })} className="field mt-1" /></label>
        <label htmlFor="draft-price" className="font-bold">판매가(원)<input id="draft-price" inputMode="numeric" value={draft.price} onChange={(event) => onChange({ ...draft, price: event.target.value.replace(/\D/g, "") })} className="field mt-1" /></label>
        <label htmlFor="draft-fabric" className="font-bold">옷감<input id="draft-fabric" value={draft.fabric} onChange={(event) => onChange({ ...draft, fabric: event.target.value })} className="field mt-1" /></label>
      </div>
      <div>
        <div className="flex items-center justify-between"><h3 className="text-lg font-black">사이즈와 재고</h3>{nextSize && <Button tone="line" onClick={() => onChange({ ...draft, rows: [...draft.rows, { size: nextSize, values: {}, stock: draft.colors.map(() => "") }].sort((a, b) => sizeOrder.indexOf(a.size) - sizeOrder.indexOf(b.size)) })}>{nextSize} 추가</Button>}</div>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[430px]">
            <thead><tr className="text-left text-[15px]"><th scope="col"><span className="sr-only">사이즈</span></th>{needed.map(({ key, label }) => <th key={key} scope="col" className="px-1 pb-1">{inTwoLines(label)}(cm)</th>)}{draft.colors.map(({ name }) => <th key={name} scope="col" className="px-1 pb-1">{name} 재고</th>)}{extra.map(({ key, label }) => <th key={key} scope="col" className="px-1 pb-1 text-stone-600">{inTwoLines(label)}(cm)</th>)}</tr></thead>
            <tbody>
              {draft.rows.map((row) => (
                <tr key={row.size}><th scope="row" className="pr-2 text-left font-black">{row.size}</th>
                  {needed.map(valueCell(row))}
                  {row.stock.map((count, index) => <td key={index} className="p-1"><input id={`s-${row.size}-${index}`} aria-label={`${row.size} ${draft.colors[index].name} 재고`} inputMode="numeric" value={count} onChange={(event) => onChange({ ...draft, rows: draft.rows.map((item) => (item === row ? { ...row, stock: row.stock.map((old, i) => (i === index ? event.target.value.replace(/\D/g, "") : old)) } : item)) })} className={cell(count.trim() === "")} /></td>)}
                  {extra.map(valueCell(row))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {extra.length > 0 && <p className="mt-2 text-stone-700">{topic(extra.map(({ label }) => label).join(", "))} 몰라도 돼요.{draft.kind === "pants" && " 안쪽 기장을 적으면 손님이 줄일 길이까지 알 수 있어요."}</p>}
      </div>
      <Choices legend="누가 입나요?" options={(["female", "male", "unisex"] as const).map((value) => ({ value, label: genderNames[value] }))} value={draft.gender ?? null} onChange={(gender) => onChange({ ...draft, gender })} />
      <label htmlFor="draft-note" className="font-bold">상품 설명<textarea id="draft-note" value={draft.note} onChange={(event) => onChange({ ...draft, note: event.target.value })} className="field mt-1 !h-28 py-3" /></label>
      {SERVER && <NoteWriter draft={draft} onWrite={onChange} />}
    </div>
  );
}

/** 비어 있는 설명을 판매자가 적은 값으로 채워 준다. */
function NoteWriter({ draft, onWrite }: { draft: Draft; onWrite: (draft: Draft) => void }) {
  const write = useWriteNote();
  if (draft.note.trim()) return null;
  // 기다리는 사이에 고친 다른 칸을 되돌리지 않도록 지금 값에 더한다.
  const fill = (note: string | null) => { const now = useWork.getState().editing; if (note && now?.id === draft.id && !now.note.trim()) onWrite({ ...now, note }); };
  return (
    <div>
      <Button tone="line" disabled={write.isPending} onClick={() => write.mutate(toCheck(draft), { onSuccess: fill })}>적은 내용으로 설명 채우기</Button>
      {write.data === null && <p role="status" className="mt-2">이름이나 옷감을 먼저 적어 주세요.</p>}
      {write.error && <p role="alert" className="error">{write.error.message}</p>}
    </div>
  );
}

/** 서버에 올리는 화면. 묻는 내용은 연습 모드와 같다. */
function ServerUpload() {
  const { editing, setEditing } = useWork();
  const save = useSaveListing();
  const [sentName, setSentName] = useState<string | null>(null);
  if (sentName) {
    return (
      <div className="wrap max-w-3xl pt-14 text-center">
        <h1 className="title wrap-anywhere">{sentName}, 올렸어요</h1><p className="mt-3 text-lg">운영자가 확인하면 손님에게 보여요.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3"><ButtonLink href="/seller">내 옷 보기</ButtonLink><Button tone="line" onClick={() => setSentName(null)}>한 벌 더 올리기</Button></div>
      </div>
    );
  }
  if (!editing) return <Bring onRead={(draft) => { save.reset(); setEditing(draft); }} />;
  const isFix = !!editing.savedId;
  const details = save.error instanceof ApiError && Array.isArray(save.error.body.details) ? save.error.body.details.map((line) => explainRefusal(String(line), editing)) : [];
  const send = () => {
    const input = toInput(editing);
    save.mutate({ id: editing.savedId, input, changedStock: changedStock(editing, input) }, { onSuccess: () => { setSentName(editing.name); setEditing(null); window.scrollTo(0, 0); } });
  };
  return (
    <Check draft={editing} request={editing.requestNote ?? null} isFix={isFix} isSending={save.isPending} onChange={setEditing} onBack={() => { setEditing(null); if (isFix) window.history.back(); }}
      failure={save.error && <div role="alert" className="rounded-xl border-2 border-alert px-4 py-3"><b>올리지 못했어요. {save.error.message}</b>{details.map((line) => <p key={line}>{line}</p>)}</div>}
      onDone={send} />
  );
}

export const UploadOnePage = () => (SERVER ? <ApprovedGate><ServerUpload /></ApprovedGate> : <PracticeUpload />);

function PracticeUpload() {
  const { editing, setEditing, submit, listings } = useWork();
  const [sentName, setSentName] = useState<string | null>(null);
  const original = listings.find((listing) => listing.id === editing?.id);
  const isFix = !!original;
  if (sentName) {
    return (
      <div className="wrap max-w-3xl pt-14 text-center">
        <h1 className="title">{sentName}, 올렸어요</h1><p className="mt-3 text-lg">운영자가 확인하면 손님에게 보여요.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3"><ButtonLink href="/ops">운영자 화면에서 확인하기</ButtonLink><Button tone="line" onClick={() => setSentName(null)}>한 벌 더 올리기</Button></div>
      </div>
    );
  }
  return (
    <SellerGate>
      {editing ? <Check draft={editing} request={original?.risk ?? null} isFix={isFix} onChange={setEditing} onBack={() => { setEditing(null); if (isFix) window.history.back(); }} onDone={() => { submit([editing]); setSentName(editing.name); setEditing(null); window.scrollTo(0, 0); }} />
        : <Bring onRead={setEditing} />}
    </SellerGate>
  );
}
