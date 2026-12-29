"use client";
import { useState } from "react";
import { useEveryProduct } from "@/api/queries";
import { CouponCard } from "@/features/checkout/coupon-card";
import { coupons } from "@/features/checkout/order-rules";
import { won } from "@/features/catalog/sample-products";
import { bestFit } from "@/features/fit/fit-rules";
import { estimateBody } from "@/features/fit/body";
import { findProduct, reviewsOf } from "@/features/catalog/products";
import { BoughtInk } from "@/features/community/scrap";
import { showLooklog } from "@/features/community/looklog";
import { newShopName, newShopPeriods, newShopPlaces, useNewShop } from "@/features/home/new-shop";
import { shipKey, tradeKey, tradeResults, useLife } from "@/features/shell/life-store";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { Bar, Page, Part, Stars, Tag, Worn } from "@/features/shell/parts";
import { boughtLines, useMyName, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Choices, Empty, Sheet, Toggle } from "@/features/shell/ui";

const undo = "min-h-11 underline underline-offset-4";
const trades = [
  { id: "t1", title: "한 카드로 1분에 코트 40벌을 샀어요", who: "손님 k***, 온결", sides: [["이 카드의 보통 주문", "한 달에 1벌"], ["오늘 14시 2분", "40벌, 7,560,000원"]] },
  { id: "t2", title: "산 옷을 스무 번 모두 반품했어요", who: "손님 m***", sides: [["다른 손님의 반품", "10건 중 1건"], ["이 손님의 반품", "20건 중 20건"]] },
  { id: "t3", title: "가게 주인이 자기 옷을 산 것 같아요", who: "솔기", sides: [["판매자의 받을 계좌", "끝자리 0417"], ["산 사람의 환불 계좌", "끝자리 0417"]] },
];

/** 임시: 한 번에 이만큼 사면 운영자가 본다. 이상 거래를 찾는 기준은 서버를 만들 때 정한다. */
const MANY_CLOTHES = 5;
/** 손님이 연습으로 한 주문 가운데 아직 보내지 않은 큰 주문. 이미 정한 주문은 일부가 취소돼 벌 수가 줄어도 두어서 되돌릴 수 있게 한다. */
function useBigOrders() {
  const orders = useShop((state) => state.orders);
  const marks = useLife((state) => state.marks);
  const name = useMyName() ?? "손님";
  return orders.flatMap((order) => {
    const lines = boughtLines([order]);
    const count = lines.reduce((sum, { quantity }) => sum + quantity, 0);
    const brands = [...new Set(lines.flatMap(({ productId }) => findProduct(productId)?.brand ?? []))];
    if (order.isSample || count < (marks[tradeKey(order.id)] ? 1 : MANY_CLOTHES) || brands.some((brand) => Number(marks[shipKey(order.id, brand)] || 0) >= 2)) return [];
    return [{ id: order.id, title: `한 번에 옷 ${count}벌을 샀어요`, who: `손님 ${name}, ${brands.join(", ")}`, sides: [["산 옷", `${count}벌`], ["결제한 금액", won(order.total)]] }];
  });
}

const useTrades = () => [...useBigOrders(), ...trades];

export function OpsDealsPage() {
  const { marks, mark } = useLife();
  const all = useTrades();
  const left = all.filter(({ id }) => !marks[tradeKey(id)]).length;
  return (
    <Page title={left > 0 ? `이상 거래 ${left}건` : "이상 거래가 없어요"}>
      <ul className="grid gap-4">{all.map(({ id, title, who, sides }) => { const done = marks[tradeKey(id)]; return (
        <li key={id} className={`rounded-2xl border-2 p-5 ${done ? "border-stone-300" : "border-ink bg-sunlight"}`}><h2 className="text-xl font-black">{title}</h2><p>{who}</p>
          {done ? <p className="mt-2"><b>{done}</b> <button type="button" className={undo} onClick={() => mark(tradeKey(id))}>되돌리기</button></p> : <><div className="mt-3 grid grid-cols-2 gap-3">{sides.map(([label, value], index) => <div key={label} className={`rounded-lg border-2 bg-white px-4 py-3 ${index ? "border-alert" : "border-stone-300"}`}><p className="text-[15px] text-stone-600">{label}</p><b className="text-lg">{value}</b></div>)}</div><div className="mt-4 flex flex-wrap justify-end gap-2"><Button tone="line" onClick={() => mark(tradeKey(id), tradeResults.ok)}>정상 거래</Button><Button onClick={() => mark(tradeKey(id), tradeResults.hold)}>거래 보류</Button></div></>}
        </li>); })}</ul>
    </Page>
  );
}

const fakeReviews = [{ id: "r1", shop: "온결", text: "최고예요 강추 최고예요 강추", stars: 5, why: "구매 기록이 없는 계정 12개가 같은 후기를 남겼어요" }];

/** 신고된 후기와 룩로그, 아직 보지 않은 수 */
function useReports() {
  const { marks, posts, reviews } = useLife();
  const reported = Object.keys(marks).filter((key) => key.startsWith("reviewReport:") && marks[key]).flatMap((mark) => {
    const key = mark.slice("reviewReport:".length);
    const [productId, ...rest] = key.split(":");
    const name = rest.join(":");
    const product = findProduct(productId);
    // 쓴 사람이 지운 후기는 볼 것이 없으므로 건수에서도 뺀다.
    const review = [...reviews.filter((item) => item.productId === productId), ...reviewsOf(productId)].find((item) => item.name === name);
    return review ? [{ key, name, product, review }] : [];
  });
  const reportedPosts = posts.filter((post) => showLooklog && marks[`report:${post.id}`]);
  const left = fakeReviews.filter(({ id }) => !marks[`fake:${id}`]).length + reported.filter(({ key }) => !marks[`judge:${key}`]).length + reportedPosts.filter(({ id }) => !marks[`judge:${id}`]).length;
  return { reported, reportedPosts, left };
}
/** 할 일 화면에서 함께 세는, 다른 메뉴에 남은 일 */
export function useOtherWork() {
  const marks = useLife((state) => state.marks);
  const deals = useTrades().filter(({ id }) => !marks[tradeKey(id)]).length;
  return [{ href: "/ops/deals", label: "이상 거래", left: deals }, { href: "/ops/reports", label: "신고", left: useReports().left }].filter(({ left }) => left > 0);
}

export function ReportsPage() {
  const { marks, mark } = useLife();
  const { reported, reportedPosts, left } = useReports();
  const Judge = ({ mine, hideKey }: { mine: string; hideKey?: string }) => marks[mine]
    ? <p className="mt-3"><b>{marks[mine]}</b> <button type="button" className={undo} onClick={() => { mark(mine); if (hideKey) mark(hideKey); }}>되돌리기</button></p>
    : <div className="mt-4 flex flex-wrap justify-end gap-2"><Button tone="line" onClick={() => mark(mine, "그대로 뒀어요.")}>그대로 두기</Button><Button onClick={() => { mark(mine, "숨겼어요."); if (hideKey) mark(hideKey, "yes"); }}>숨기기</Button></div>;
  return (
    <Page title={left > 0 ? `신고 접수 ${left}건` : "접수된 신고가 없어요"}>
      <ul className="grid gap-4">
        {reported.map(({ key, name, product, review }) => <li key={key} className="rounded-2xl border-2 border-ink p-5"><h2 className="text-xl font-black">{product?.name} 후기를 신고했어요</h2><div className="mt-2 flex items-center gap-3"><Stars value={review.stars} />{name} 님</div><p className="mt-1 text-lg">{review.text}</p><Judge mine={`judge:${key}`} hideKey={`hide:${key}`} /></li>)}
        {reportedPosts.map((post) => <li key={post.id} className="flex gap-5 rounded-2xl border-2 border-ink p-5"><Worn body={post.body} outfit={post.outfit} label={post.text} className="h-40 w-24 shrink-0" /><div className="flex-1"><h2 className="text-xl font-black">{post.author} 님의 룩로그를 신고했어요</h2><p className="mt-1 text-lg">{post.text}</p><BoughtInk bought={post.bought} /><Judge mine={`judge:${post.id}`} hideKey={`hide:${post.id}`} /></div></li>)}
        {fakeReviews.map(({ id, shop, text, stars, why }) => <li key={id} className={`rounded-2xl border-2 p-5 ${marks[`fake:${id}`] ? "border-stone-300" : "border-ink bg-sunlight"}`}><h2 className="text-xl font-black">{why}</h2><div className="mt-2 flex items-center gap-3"><Stars value={stars} />{shop}</div><p className="mt-1 text-lg">{text}</p><Judge mine={`fake:${id}`} /></li>)}
      </ul>
    </Page>
  );
}

const guests = [{ id: "g1", name: "하린", since: "11월", orders: 7, role: "손님" }, { id: "g2", name: "온결", since: "10월", orders: 132, role: "판매자" }, { id: "g3", name: "민재", since: "12월", orders: 2, role: "손님" }, { id: "g4", name: "느린재단", since: "11월", orders: 58, role: "판매자" }, { id: "g5", name: "수아", since: "12월", orders: 1, role: "손님" }];

/** 바로 멈추지 않고 까닭을 적게 한다. 적은 까닭은 회원 목록에 남는다. */
function StopSheet({ name, onStop, onClose }: { name: string; onStop: (why: string) => void; onClose: () => void }) {
  const [why, setWhy] = useState("");
  return (
    <Sheet title={`${name} 님의 이용을 멈출까요?`} open onClose={onClose} action={<Button className="w-full" disabled={!why.trim()} onClick={() => onStop(why.trim())}>이용 멈추기</Button>}>
      <p>다시 열 때까지 주문하거나 팔 수 없어요.</p>
      <label htmlFor="stop-why" className="mt-4 block font-bold">멈추는 이유<textarea id="stop-why" maxLength={100} value={why} onChange={(event) => setWhy(event.target.value)} className="field mt-2 !h-24 py-3" /></label>
    </Sheet>
  );
}

export function MembersPage() {
  const [stopping, setStopping] = useState<{ id: string; name: string } | null>(null);
  const myName = useMyName();
  const orders = useShop((state) => state.orders);
  const { marks, mark } = useLife();
  const [text, setText] = useState("");
  const [role, setRole] = useState("모두");
  const rows = [...(myName ? [{ id: "me", name: myName, since: "12월", orders: boughtLines(orders.filter((order) => !order.isSample)).reduce((sum, { quantity }) => sum + quantity, 0), role: "손님" }] : []), ...guests].filter((guest) => guest.name.includes(text.trim()) && (role === "모두" || guest.role === role));
  return (
    <Page title="회원">
      <div className="flex flex-wrap items-center gap-3"><input id="member-search" type="search" aria-label="이름으로 찾기" placeholder="이름으로 찾기" value={text} onChange={(event) => setText(event.target.value)} className="field !h-12 sm:!w-64" /><Choices hideLegend legend="역할" value={role} onChange={setRole} options={["모두", "손님", "판매자"].map((value) => ({ value, label: value }))} /></div>
      <ul className="mt-5 border-t-2 border-ink">{rows.map((guest) => { const stopped = marks[`stop:${guest.id}`]; return <li key={guest.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-stone-200 py-3"><b className="w-24 text-lg">{guest.name}</b><Tag tone={guest.role === "판매자" ? "sun" : "line"}>{guest.role}</Tag><span className="flex-1 whitespace-nowrap">{guest.since} 가입, {guest.role === "판매자" ? "판" : "산"} 옷 {guest.orders}벌</span>{guest.role === "손님" && <span className="text-stone-600 max-sm:hidden">몸 치수는 볼 수 없음</span>}<button type="button" className="min-h-11 font-bold underline underline-offset-4" onClick={() => (stopped ? mark(`stop:${guest.id}`) : setStopping(guest))}>{stopped ? "멈춘 계정, 다시 열기" : "이용 멈추기"}</button>{stopped && stopped !== "yes" && <p className="w-full whitespace-pre-line wrap-anywhere text-stone-600">멈춘 이유: {stopped}</p>}</li>; })}</ul>
      {stopping && <StopSheet name={stopping.name} onClose={() => setStopping(null)} onStop={(why) => { mark(`stop:${stopping.id}`, why); setStopping(null); }} />}
      {rows.length === 0 && <Empty title="찾는 회원이 없어요"><Button onClick={() => { setText(""); setRole("모두"); }}>모두 보기</Button></Empty>}
    </Page>
  );
}

const shapes = ([["여성 155cm, 48kg", "female", 155, 48], ["여성 165cm, 58kg", "female", 165, 58], ["여성 170cm, 82kg", "female", 170, 82], ["남성 168cm, 60kg", "male", 168, 60], ["남성 176cm, 70kg", "male", 176, 70], ["남성 185cm, 98kg", "male", 185, 98]] as const)
  .map(([label, sex, heightCm, weightKg]) => ({ label, body: estimateBody({ sex, heightCm, weightKg, age: 30 }) }));

/** 새 가게를 어디에 얼마나 보일지 운영자가 고른다. */
function NewShopSlot() {
  const mark = useLife((state) => state.mark);
  const shown = useNewShop();
  const [place, setPlace] = useState<string>(newShopPlaces[1]);
  const [period, setPeriod] = useState<string>(newShopPeriods[1]);
  const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));
  return (
    <div className="rounded-2xl border-2 border-stone-300 p-5">
      <p className="text-lg"><b>{newShopName}</b> 이번 주 입점</p>
      {shown ? <p className="mt-2 text-lg"><b>{shown.place}에 {shown.period} 동안 노출 중</b> <button type="button" className={`${undo} ml-2`} onClick={() => mark("newShop")}>변경</button></p> : <>
        <div className="mt-5 grid gap-5 md:grid-cols-2"><Choices legend="위치" value={place} onChange={setPlace} options={toOptions(newShopPlaces)} /><Choices legend="기간" value={period} onChange={setPeriod} options={toOptions(newShopPeriods)} /></div>
        <div className="mt-5 flex justify-end"><Button onClick={() => mark("newShop", `${place}|${period}`)}>노출하기</Button></div>
      </>}
    </div>
  );
}

/** 브라우저에 남은 옷만 세면 비율이 틀리므로, 파는 옷을 모두 받아서 계산한다. */
function FitPercents() {
  const { data: products, error, isPending, refetch } = useEveryProduct();
  if (isPending) return <BoxLoading />;
  if (!products) return <LoadFailed what="옷을" error={error} onRetry={() => void refetch()} />;
  if (products.length === 0) return <p>아직 파는 옷이 없어요.</p>;
  const rows = shapes.map(({ label, body }) => ({ label, percent: Math.round((products.filter((product) => bestFit(body, product, "snug").wearable).length / products.length) * 100) })).sort((a, b) => a.percent - b.percent);
  return <><dl className="grid gap-3">{rows.map(({ label, percent }, index) => <div key={label} className="flex items-center gap-4"><dt className="w-36 shrink-0">{label}</dt><dd className="flex flex-1 items-center gap-3"><Bar percent={percent} tone={index === 0 ? "bg-alert" : undefined} /><b className="w-12 text-right">{percent}%</b></dd></div>)}</dl><p className="mt-3 text-stone-600">파는 옷 {products.length}벌 가운데 맞는 사이즈가 있는 옷의 비율이에요.</p></>;
}

export function EventsPage() {
  return (
    <Page title="쿠폰과 새 가게">
      <Part title="체형별 맞는 옷 비율"><FitPercents /></Part>
      <Part title="쿠폰"><ul className="grid gap-3 sm:grid-cols-3">{coupons.map((coupon) => <li key={coupon.id}><CouponCard {...coupon} /></li>)}</ul></Part>
      <Part title="신규 입점 노출"><NewShopSlot /></Part>
    </Page>
  );
}
