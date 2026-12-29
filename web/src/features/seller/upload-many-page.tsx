"use client";
import { useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { won } from "@/features/catalog/sample-products";
import { Button, ButtonLink, Choices } from "@/features/shell/ui";
import { findOddValues, priceOf, toProduct } from "./draft-rules";
import { readBatch } from "./sample-seller-data";
import { SellerGate } from "./seller-gate";
import type { BatchItem, Draft } from "./seller-types";
import { useWork } from "./work-store";

const Picture = ({ draft }: { draft: Draft }) => <ProductPicture product={toProduct(draft, "")} className="size-full" />;
const isReady = (item: BatchItem) => (!item.ask || item.answer !== null) && priceOf(item.draft) > 0 && item.draft.name.trim() !== "";

function AskCard({ item, onAnswer }: { item: BatchItem; onAnswer: (change: Partial<Draft>, answer: string | null) => void }) {
  const [price, setPrice] = useState("");
  const { draft } = item;
  const odd = findOddValues(draft)[0];
  const setSize = (value: string) => ({ rows: draft.rows.map((row) => (row.size === odd.size ? { ...row, values: { ...row.values, [odd.key]: value } } : row)) });
  const amount = Number(price.replace(/\D/g, ""));
  const undo = () => onAnswer({ size: { confirmed: [], rows: draft.rows.map((row) => (row.size === "L" && item.ask === "size" ? { ...row, values: { ...row.values, waist: "420" } } : row)) }, fabric: { fabric: "" }, photos: {}, price: { price: "" } }[item.ask!], null);

  return (
    <li className={`grid grid-cols-[84px_minmax(0,1fr)] gap-4 rounded-xl border-2 p-4 ${item.answer ? "border-stone-300" : "border-ink bg-sunlight"}`}>
      <div className="h-28 rounded-lg bg-white p-2"><Picture draft={draft} /></div>
      <div>
        <p>{draft.name}</p>
        {item.answer ? <><b className="text-lg">{item.answer}</b><br /><button type="button" className="min-h-11 underline underline-offset-4" onClick={undo}>되돌리기</button></> : <>
          <b className="text-lg">{{ size: odd && `${odd.size} ${odd.label}, ${odd.value}cm가 맞나요?`, fabric: "무슨 옷감인가요?", photos: "사진 두 장이 같은 옷인가요?", price: "얼마에 파나요?" }[item.ask!]}</b>
          <p>{{ size: odd && `${odd.nearSize} 사이즈는 ${odd.nearValue}cm예요.`, fabric: "넣은 자료에 옷감이 없었어요.", photos: "색이 조금 달라 보여요.", price: "가격이 비어 있어요." }[item.ask!]}</p>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            {item.ask === "size" && odd && <><Button tone="line" onClick={() => onAnswer({ confirmed: [`${odd.size}.${odd.key}`] }, `${odd.value}cm로 두었어요.`)}>{odd.value}cm가 맞아요</Button>{odd.fix !== null && <Button onClick={() => onAnswer(setSize(String(odd.fix)), `${odd.size} ${odd.label}, ${odd.fix}cm로 고쳤어요.`)}>{odd.fix}cm로 고치기</Button>}</>}
            {item.ask === "fabric" && ["면", "폴리에스터"].map((fabric) => <Button key={fabric} tone="line" onClick={() => onAnswer({ fabric: `${fabric} 100%` }, `옷감을 ${fabric}로 적었어요.`.replace("면로", "면으로"))}>{fabric}</Button>)}
            {item.ask === "photos" && <><Button tone="line" onClick={() => onAnswer({}, "두 번째 사진은 뺐어요.")}>다른 옷이에요</Button><Button onClick={() => onAnswer({}, "사진 두 장을 한 벌로 묶었어요.")}>같은 옷이에요</Button></>}
            {item.ask === "price" && <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (amount) onAnswer({ price: String(amount) }, `${won(amount)}으로 적었어요.`); }}><input id="batch-price" aria-label={`${draft.name} 가격`} inputMode="numeric" placeholder="36000" value={price} onChange={(event) => setPrice(event.target.value)} className="field !h-12 !w-32" /><Button type="submit" disabled={!amount}>저장</Button></form>}
          </div>
        </>}
      </div>
    </li>
  );
}

function Batch() {
  const { batch, setBatch, submit } = useWork();
  const [view, setView] = useState<"picture" | "table">("picture");
  const [sentCount, setSentCount] = useState(0);
  const change = (id: string, draftChange: Partial<Draft>, answer?: string | null) =>
    setBatch(batch.map((item) => (item.draft.id === id ? { ...item, draft: { ...item.draft, ...draftChange }, answer: answer === undefined ? item.answer : answer } : item)));

  if (sentCount > 0) {
    return (
      <div className="wrap max-w-3xl pt-14 text-center">
        <h1 className="title">{sentCount}벌을 올렸어요</h1><p className="mt-3 text-lg">운영자가 확인하면 손님에게 보여요.{batch.length > 0 && ` 남은 ${batch.length}벌은 저장해 두었어요.`}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">{batch.length > 0 && <Button onClick={() => setSentCount(0)}>남은 {batch.length}벌 확인하기</Button>}<ButtonLink href="/ops" tone={batch.length ? "line" : "dark"}>운영자 화면에서 확인하기</ButtonLink></div>
      </div>
    );
  }
  if (batch.length === 0) {
    return (
      <div className="wrap max-w-5xl pt-10">
        <h1 className="title">오늘 들어온 옷을 한 번에 올려요</h1><p className="mt-3 text-[17px]">사진은 정리하지 않아도 돼요. 같은 옷끼리 AI가 묶어 줘요.</p>
        <div className="mt-7 grid justify-items-center gap-5 rounded-2xl border-3 border-dashed border-ink bg-sunlight px-5 py-14 text-center">
          <h2 className="text-2xl font-black">사진 폴더와 엑셀을 여기에 놓아요</h2><p>엑셀은 받은 모양 그대로 넣어요. 없으면 거래처 메시지나 종이 사이즈표 사진도 돼요.</p>
          <Button onClick={() => { setBatch(readBatch()); window.scrollTo(0, 0); }}>사진과 엑셀 올리기</Button>
        </div>
      </div>
    );
  }
  const asks = batch.filter((item) => item.ask);
  const ready = batch.filter(isReady);
  // 표에서 이름이나 가격을 지워도 줄이 사라지지 않게 답을 기다리는 옷만 뺀다.
  const listed = batch.filter((item) => !item.ask || item.answer !== null);
  const left = batch.length - ready.length;
  return (
    <div className="wrap max-w-6xl">
      <h1 className="title pt-10">{left > 0 ? `${batch.length}벌 가운데 ${left}벌만 확인해 주세요` : `${batch.length}벌을 모두 올릴 수 있어요`}</h1>
      {asks.length > 0 && <ul className="mt-6 grid gap-4 md:grid-cols-2">{asks.map((item) => <AskCard key={item.draft.id} item={item} onAnswer={(draftChange, answer) => change(item.draft.id, draftChange, answer)} />)}</ul>}
      {listed.length > 0 && <>
        <div className="mb-4 mt-10 flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-black">바로 올릴 수 있는 옷 {ready.length}벌</h2><Choices hideLegend legend="보기" value={view} onChange={setView} options={[{ value: "picture", label: "그림으로 보기" }, { value: "table", label: "표로 고치기" }]} /></div>
        {view === "picture" ? <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">{listed.map(({ draft }) => <li key={draft.id}><div className="aspect-[4/5] rounded-xl bg-[#f1efec] p-3"><Picture draft={draft} /></div><b className="mt-1.5 block leading-snug">{draft.name}</b>{won(priceOf(draft))}</li>)}</ul>
          : <table className="w-full max-w-3xl"><thead><tr className="text-left"><th scope="col" className="pb-1">상품 이름</th><th scope="col" className="pb-1">가격(원)</th></tr></thead><tbody>{listed.map(({ draft }) => <tr key={draft.id}><td className="py-1 pr-2"><input id={`n-${draft.id}`} aria-label={`${draft.name} 이름`} value={draft.name} onChange={(event) => change(draft.id, { name: event.target.value })} className="field !h-11" /></td><td className="w-36 py-1"><input id={`p-${draft.id}`} aria-label={`${draft.name} 가격`} inputMode="numeric" value={draft.price} onChange={(event) => change(draft.id, { price: event.target.value.replace(/\D/g, "") })} className="field !h-11" /></td></tr>)}</tbody></table>}
      </>}
      <div className="sticky bottom-0 z-10 mt-8 flex justify-end border-t-2 border-ink bg-white py-4"><Button disabled={ready.length === 0} onClick={() => { submit(ready.map((item) => item.draft)); setBatch(batch.filter((item) => !isReady(item))); setSentCount(ready.length); window.scrollTo(0, 0); }}>{left > 0 ? `준비된 ${ready.length}벌 먼저 올리기` : `${ready.length}벌 올리기`}</Button></div>
    </div>
  );
}
export const UploadManyPage = () => <SellerGate><Batch /></SellerGate>;
