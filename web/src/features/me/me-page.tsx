"use client";
import { Bell, BookImage, Brain, CreditCard, Gift, MessageCircle, Package, Ruler, Scissors, Shirt, Sparkles, Star, Store, Ticket, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import type { OrderItem, ReviewFit, Shipment } from "@/api/contract";
import { useCancelOrder, useForget, useLogout, useMe, useMemories, useMyReviews, useOrders, useReceived, useRemoveReview, useReturns, useWriteReview } from "@/api/queries";
import { SERVER } from "@/api/server";
import { ItemReturn } from "./item-return";
import { RepairReviewSheet } from "@/features/care/repair-review-sheets";
import { useRepairs } from "@/features/care/use-repairs";
import { ProductPicture } from "@/features/catalog/product-card";
import { PostCard } from "@/features/community/community-page";
import { showLooklog } from "@/features/community/looklog";
import { findProduct } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { CouponCard } from "@/features/checkout/coupon-card";
import { coupons, payWays, sellerCouponOf } from "@/features/checkout/order-rules";
import { preferenceNames } from "@/features/fit/fit-rules";
import { type Taste, tastes } from "@/features/today/looks";
import { useWork } from "@/features/seller/work-store";
import { isHeld, isMine, reviewFitNames, useLife } from "@/features/shell/life-store";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { LinkRow, MemberOnly, Page, Part, Stars, Tag, Worn } from "@/features/shell/parts";
import { type Member, slotOf, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Choices, Empty, Sheet, Toggle } from "@/features/shell/ui";
import { shows } from "@/features/shell/unready";

const home = { href: "/me", label: "마이페이지" };
export const shipSteps = ["결제했어요", "준비하고 있어요", "보냈어요", "도착했어요"];
const shipStatuses: Shipment["status"][] = ["paid", "preparing", "shipped", "delivered"];

function Hub({ member }: { member: Member }) {
  const set = useShop((state) => state.set);
  const orders = useOrders().data;
  const logout = useLogout();
  const me = useMe().data;
  const hasBody = useShop((state) => !!state.member);
  const { taste, friends, gifts, marks, posts } = useLife();
  const { repairs } = useRepairs();
  const myReviews = useMyReviews().data;
  const questions = useWork((state) => state.questions).filter((item) => item.isMine);
  const row = (href: string, Icon: typeof Bell, title: string, note?: ReactNode) => <LinkRow key={href} href={href} icon={<Icon size={23} />} title={title} note={note} />;
  return (
    <Page title={`${member.name} 님`} action={<button type="button" disabled={logout.isPending} onClick={() => logout.mutate()} className="min-h-11 text-stone-600 underline underline-offset-4">로그아웃</button>}>
      {logout.error && <p role="alert" className="mb-5 rounded-xl border-2 border-alert px-4 py-3 font-bold">로그아웃하지 못했어요. {logout.error.message}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {!hasBody ? <Link href="/join" onClick={() => set({ returnTo: "/me" })} className="press-card flex items-center gap-4 rounded-2xl bg-sunlight p-5"><Ruler size={44} /><span><b className="block text-xl font-black">체형 입력</b>키와 몸무게로 내 마네킹 만들기</span></Link>
        : <Link href="/report" className="press-card flex items-center gap-4 rounded-2xl bg-sunlight p-5"><Worn body={member.body} outfit={{}} label="내 몸" className="h-32 w-20" /><span><b className="block text-xl font-black">내 체형</b>{member.info.heightCm}cm, {member.info.weightKg}kg<br />{preferenceNames[member.preference]}을 입는 편</span></Link>}
        <Link href="/taste" className="press-card flex items-center gap-4 rounded-2xl bg-[#ffdce5] p-5"><Sparkles size={44} /><span><b className="block text-xl font-black">내 추구미</b>{taste ? tastes[taste as Taste].name : "다섯 번 골라 찾아보기"}</span></Link>
      </div>
      <div className="mt-8 grid gap-x-12 md:grid-cols-2">
        <Part title="쇼핑">{[row("/me/orders", Package, "주문 내역", orders && `${orders.length}건`), row("/me/repairs", Scissors, "수선 / 맞춤 제작", repairs && `${repairs.length}건`), shows.gift && row("/me/gifts", Gift, "선물", `${gifts.length}건`), row("/me/coupons", Ticket, "쿠폰", !SERVER && `${[...coupons.map(({ id }) => id), ...(marks.sellerCoupon && marks.gotSellerCoupon ? ["seller"] : [])].filter((id) => !marks[`usedCoupon:${id}`]).length}장`), row("/me/pay", CreditCard, "결제 정보")]}</Part>
        <div className="max-md:mt-10"><Part title="내 기록">{[row("/closet", Shirt, "내 옷장"), row("/me/reviews", Star, "내가 쓴 후기", myReviews && `${myReviews.length}개`), showLooklog && row("/me/posts", BookImage, "내 룩로그", `${posts.filter((post) => isMine(post, member)).length}개`), shows.askSeller && row("/me/questions", MessageCircle, "내 질문", `${questions.length}개`), shows.friends && row("/me/friends", Users, "친구", `${friends.length}명`), row("/me/memories", Brain, "껄룩이가 기억하는 취향"), shows.alerts && row("/alerts", Bell, "알림"), me?.shop && row("/seller", Store, "판매자 센터", me.shop.name), me?.role === "operator" && row("/ops", Store, "운영자 센터")]}</Part></div>
      </div>
    </Page>
  );
}

function ReviewSheet({ line, member, onClose }: { line: OrderItem; member: Member; onClose: () => void }) {
  const { posts, put } = useLife();
  const write = useWriteReview();
  const wearing = useShop((state) => state.wearing);
  const [stars, setStars] = useState(0);
  const [fit, setFit] = useState<ReviewFit | null>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState(false);
  const [showHeight, setShowHeight] = useState(false);
  const heightCm = useShop((state) => state.member?.info.heightCm);
  const save = () => {
    const { productId, size, color, hemCutCm } = line;
    const outfit = { ...wearing, [slotOf(line.product.kind)]: { productId, size, colorName: color.name, hemCutCm } };
    write.mutate({ orderItemId: line.id, stars, fit: fit!, text: text.trim(), showHeight }, { onSuccess: () => {
      if (photo) put({ posts: [{ id: `m${posts.length}`, author: member.name, body: member.body, heightCm: member.info.heightCm, text: text.trim(), outfit, bought: true, wants: 0, mine: true }, ...posts] });
      onClose();
    } });
  };
  return (
    <Sheet title={`${line.name} 후기`} open onClose={onClose} locked={write.isPending} action={<div className="grid gap-2"><p className="text-stone-600">상품 화면에 누구나 볼 수 있게 올라가요. 이름은 첫 글자만 보여요.</p>{write.error && <p role="alert" className="font-bold text-alert">{write.error.message}</p>}<Button className="w-full" disabled={!stars || !fit || !text.trim() || write.isPending} onClick={save}>후기 올리기</Button></div>}>
      <div className="grid gap-5"><Stars value={stars} onChange={setStars} /><Choices legend={`${line.size} 사이즈가 어땠나요?`} value={fit} onChange={setFit} options={(Object.keys(reviewFitNames) as ReviewFit[]).map((value) => ({ value, label: reviewFitNames[value] }))} />
        <label htmlFor="review-text" className="font-bold">입어 보니 어땠나요?<textarea id="review-text" maxLength={300} value={text} onChange={(event) => setText(event.target.value)} className="field mt-2 !h-28 py-3" /></label>{heightCm && <Toggle label={`내 키(${heightCm}cm)도 함께 보여 주기`} checked={showHeight} onChange={setShowHeight} />}{showLooklog && heightCm && <Toggle label="입은 모습도 룩로그에 올리기" checked={photo} onChange={setPhoto} />}</div>
    </Sheet>
  );
}

function Orders({ member }: { member: Member }) {
  const { data: orders, error, isPending, refetch } = useOrders();
  const cancel = useCancelOrder();
  const receive = useReceived();
  const returns = useReturns();
  const marks = useLife((state) => state.marks);
  const myShop = useMe().data?.shop?.name;
  const [reviewing, setReviewing] = useState<OrderItem | null>(null);
  const [repairReviewing, setRepairReviewing] = useState<{ orderId: string; shopName: string } | null>(null);
  if (isPending) return <Page title="주문 내역" back={home}><BoxLoading /></Page>;
  if (!orders) return <Page title="주문 내역" back={home}><LoadFailed what="주문을" error={error} onRetry={() => void refetch()} /></Page>;
  return (
    <Page title="주문 내역" back={home}>
      {orders.length === 0 && <Empty title="아직 주문한 옷이 없어요"><ButtonLink href="/">쇼핑 계속하기</ButtonLink></Empty>}
      <ul className="grid gap-8">
        {orders.map((order) => {
          const canceled = !!order.canceledAt;
          return (
            <li key={order.id} className="rounded-2xl border-2 border-stone-300 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-xl font-black">{new Date(order.orderedAt).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })} 주문</h2><b>{won(order.total)}</b></div>
              <p className="text-stone-600">주문번호 <span className="tabular-nums">{order.orderNumber}</span></p>
              {canceled && <p className="mt-3"><Tag tone="alert">취소했어요</Tag></p>}
              {!SERVER && !canceled && isHeld(marks, order.id) && <p className="mt-3 rounded-xl bg-sunlight px-4 py-3"><b>운영자가 이 주문을 확인하고 있어요</b><br />확인이 끝나면 판매자가 옷을 보내요.</p>}
              {order.shipments.map(({ id, brand, status, itemIds, carrier, trackingNumber, canceledAt, cancelReason }) => {
                const canceled = !!order.canceledAt || !!canceledAt;
                const step = shipStatuses.indexOf(status);
                const items = order.items.filter((item) => itemIds.includes(item.id));
                return <section key={id} aria-label={brand} className="mt-5">
              {order.shipments.length > 1 && <h3 className="font-bold">{brand}</h3>}
              {cancelReason && <p className="mt-3 rounded-xl bg-sunlight px-4 py-3"><b>판매자가 보낼 수 없어서 취소했어요</b><br /><span className="whitespace-pre-line wrap-anywhere">{cancelReason}</span></p>}
              {!canceled && <ol className="mt-3 grid grid-cols-4 text-center text-[15px]">{shipSteps.map((name, index) => <li key={name} aria-current={index === step ? "step" : undefined} className={`border-t-4 pt-2 ${index <= step ? "border-ink font-bold" : "border-stone-200 text-stone-500"}`}>{name}</li>)}</ol>}
              <ul className="mt-4">{items.map((item) =>
                <li key={item.id} className="flex flex-wrap items-center gap-4 border-t border-stone-200 py-3"><ProductPicture product={item.product} color={item.color} className="h-20 w-17 rounded-lg bg-[#f1efec] p-1" /><span className="min-w-36 flex-1 wrap-anywhere"><b className="block">{item.name}</b><span className="text-stone-600">{item.color.name}, {item.size}, {item.quantity}벌{item.hemCutCm > 0 && `, ${item.hemCutCm}cm 줄임`}</span></span>{!canceled && status === "delivered" && !(SERVER && brand === myShop) && <Button tone="line" className="!min-h-11" disabled={item.reviewed} onClick={() => setReviewing(item)}>{item.reviewed ? "후기를 썼어요" : "후기 쓰기"}</Button>}{!canceled && (status === "shipped" || status === "delivered") && <ItemReturn item={item} returns={returns} />}</li>)}</ul>
              {!canceled && trackingNumber && <p>{carrier}, 송장 번호 <span className="tabular-nums">{trackingNumber}</span></p>}
              {!canceled && status === "preparing" && <p className="text-stone-600">준비를 시작해서 취소할 수 없어요.{items.some((item) => item.hemCutCm === 0) && " 옷을 보낸 뒤에 반품할 수 있어요."}{items.some((item) => item.hemCutCm > 0) && " 수선한 옷은 반품이 안 돼요."}</p>}
              {receive.error && receive.variables === id && <p role="alert" className="mt-3 font-bold text-alert">{receive.error.message}</p>}
              {!canceled && status === "shipped" && <p className="text-right"><button type="button" disabled={receive.isPending} onClick={() => receive.mutate(id)} className="min-h-11 font-bold underline underline-offset-4">잘 받았어요</button></p>}
              </section>; })}
              {cancel.error && cancel.variables === order.id && <p role="alert" className="mt-3 font-bold text-alert">{cancel.error.message}</p>}
              {!canceled && <div className="mt-2 flex flex-wrap justify-end gap-x-5">{order.shipments.every(({ status, canceledAt }) => canceledAt || status === "paid") && <button type="button" disabled={cancel.isPending} onClick={() => cancel.mutate(order.id)} className="min-h-11 underline underline-offset-4">주문 취소</button>}{order.repairShop?.canReview && <Button tone="line" className="!min-h-11" onClick={() => setRepairReviewing({ orderId: order.id, shopName: order.repairShop!.name })}>수선 후기 쓰기</Button>}</div>}
            </li>
          );
        })}
      </ul>
      {reviewing && <ReviewSheet line={reviewing} member={member} onClose={() => setReviewing(null)} />}
      {repairReviewing && <RepairReviewSheet {...repairReviewing} onClose={() => setRepairReviewing(null)} />}
    </Page>
  );
}

function Friends() {
  const router = useRouter();
  const { friends, marks, mark, put } = useLife();
  const [invited, setInvited] = useState(false);
  const invite = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/join`); setInvited(true); } catch { setInvited(false); }
  };
  return (
    <Page title="친구" back={home} action={<Button onClick={() => void invite()}>{invited ? "링크 복사 완료" : "친구 초대하기"}</Button>}>
      <Toggle label="친구에게 내 마네킹 공개" checked={marks.hideMannequin !== "yes"} onChange={(on) => mark("hideMannequin", on ? "" : "yes")} />
      <ul className="mt-5 grid gap-4 sm:grid-cols-3">
        {friends.map((friend) => <li key={friend.id} className="rounded-2xl border-2 border-stone-200 p-4 text-center">
          {friend.shares ? <Worn body={friend.member.body} outfit={{}} label={`${friend.member.name}의 아바타`} className="h-48 w-full" /> : <div className="grid h-48 place-items-center rounded-xl bg-stone-100 text-stone-600">비공개</div>}
          <h2 className="mt-3 text-xl font-black">{friend.member.name} <span className="text-base font-normal text-stone-600">{friend.relation}</span></h2>
          <div className="mt-3 grid gap-2">{friend.shares ? <Button className="!min-h-11" onClick={() => { put({ togetherId: friend.id }); router.push("/closet"); }}>함께 입어 보기</Button> : <Button tone="line" className="!min-h-11" disabled={!!marks[`asked:${friend.id}`]} onClick={() => mark(`asked:${friend.id}`, "yes")}>{marks[`asked:${friend.id}`] ? "요청 완료" : "공개 요청"}</Button>}</div>
        </li>)}
      </ul>
    </Page>
  );
}

function CouponsPart() {
  const { marks, mark } = useLife();
  const sent = sellerCouponOf(marks);
  const sentUsed = !!marks["usedCoupon:seller"];
  if (SERVER) return <Page title="쿠폰" back={home}><Empty title="쓸 수 있는 쿠폰은 주문할 때 보여요"><ButtonLink href="/cart">장바구니 보기</ButtonLink></Empty></Page>;
  return (
    <Page title="쿠폰" back={home}>
      <ul className="grid gap-4 sm:grid-cols-2">
        {coupons.map((coupon) => { const used = !!marks[`usedCoupon:${coupon.id}`]; return <li key={coupon.id}><CouponCard {...coupon} dim={used}>{used && <Tag>사용 완료</Tag>}</CouponCard></li>; })}
        {sent && <li><CouponCard {...sent} dim={sentUsed}>{sentUsed ? <Tag>사용 완료</Tag> : <Button className="!min-h-11 !px-4 whitespace-nowrap" disabled={!!marks["gotSellerCoupon"]} onClick={() => mark("gotSellerCoupon", "yes")}>{marks["gotSellerCoupon"] ? "받았어요" : "받기"}</Button>}</CouponCard></li>}
      </ul>
    </Page>
  );
}

function Pay() {
  const { marks, mark } = useLife();
  const lastAddress = useOrders().data?.find((order) => order.receiver)?.receiver?.address;
  return (
    <Page narrow title="결제 정보" back={home}>
      <Choices legend="자주 쓰는 결제 방법" value={(marks.payWay || "card") as keyof typeof payWays} onChange={(value) => mark("payWay", value)} options={(Object.keys(payWays) as (keyof typeof payWays)[]).map((value) => ({ value, label: payWays[value] }))} />
      <label htmlFor="me-address" className="mt-7 block font-bold">받을 곳<input id="me-address" value={marks.address ?? lastAddress ?? ""} onChange={(event) => mark("address", event.target.value)} className="field mt-2" /></label>
    </Page>
  );
}

function Repairs() {
  const { repairs, error, retry } = useRepairs();
  if (!repairs) return <Page title="수선 / 맞춤 제작" back={home}>{error ? <LoadFailed what="맡긴 옷을" error={error} onRetry={retry} /> : <BoxLoading />}</Page>;
  return (
    <Page title="수선 / 맞춤 제작" back={home} action={<ButtonLink href="/care">새로 맡기기</ButtonLink>}>
      {repairs.length === 0 ? <Empty title="맡긴 옷이 없어요"><ButtonLink href="/care" tone="line">수선 맡기기</ButtonLink></Empty> : <ul className="border-t-2 border-ink">{repairs.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 py-4"><span><b className="block text-lg">{item.title}</b>{item.detail}, {item.shop}</span><span className="flex items-center gap-3"><b>{won(item.price)}</b><Tag tone="sun">맡겼어요</Tag></span></li>)}</ul>}
    </Page>
  );
}

function Gifts() {
  const gifts = useLife((state) => state.gifts);
  return (
    <Page title="선물" back={home}>
      {gifts.length === 0 ? <Empty title="보낸 선물이 없어요"><ButtonLink href="/gift/knit">선물하기</ButtonLink></Empty> : <ul className="border-t-2 border-ink">{gifts.map((gift) => { const product = findProduct(gift.productId)!; const received = gift.receivedId && gift.receivedId !== gift.productId; return <li key={gift.id} className="flex items-center gap-4 border-b border-stone-200 py-4"><ProductPicture product={product} className="h-20 w-17 rounded-lg bg-[#f1efec] p-1" /><span className="flex-1"><b className="block text-lg">{gift.to}에게 보낸 {product.name}</b>{received ? "다른 디자인으로 받음" : gift.message}</span><Tag tone={gift.size ? "dark" : "line"}>{gift.size ? "받았어요" : "고르는 중"}</Tag></li>; })}</ul>}
    </Page>
  );
}

function MyReviews() {
  const { data: reviews, error, refetch } = useMyReviews();
  const remove = useRemoveReview();
  if (!reviews) return <Page title="내가 쓴 후기" back={home}>{error ? <LoadFailed what="후기를" error={error} onRetry={() => void refetch()} /> : <BoxLoading />}</Page>;
  return (
    <Page title="내가 쓴 후기" back={home}>
      {reviews.length === 0 ? <Empty title="아직 쓴 후기가 없어요"><ButtonLink href="/me/orders">주문 내역 보기</ButtonLink></Empty> : <ul className="border-t-2 border-ink">{reviews.map(({ id, product, size, stars, fit, text, answer }) => <li key={id} className="border-b border-stone-200 py-4"><div className="flex items-center justify-between gap-4"><Link href={`/products/${product.id}`} className="text-lg font-bold underline-offset-4 wrap-anywhere hover:underline">{product.name} {size}</Link><button type="button" aria-label={`${product.name} 후기 지우기`} disabled={remove.isPending} onClick={() => remove.mutate(id)} className="min-h-11 shrink-0 underline underline-offset-4">지우기</button></div><Stars value={stars} /><p className="mt-1 whitespace-pre-line wrap-anywhere">{fit && <b>사이즈가 {reviewFitNames[fit]}. </b>}{text}</p>{answer && <p className="mt-2 rounded-xl bg-stone-100 px-4 py-3"><b>판매자 답글</b> {answer}</p>}</li>)}</ul>}
      {remove.error && <p role="alert" className="mt-3 font-bold text-alert">지우지 못했어요. {remove.error.message}</p>}
    </Page>
  );
}

function MyPosts({ member }: { member: Member }) {
  const posts = useLife((state) => state.posts).filter((post) => isMine(post, member));
  return (
    <Page title="내 룩로그" back={home} action={<ButtonLink href="/community/new">자랑하기</ButtonLink>}>
      {posts.length === 0 ? <Empty title="아직 올린 모습이 없어요"><ButtonLink href="/community" tone="line">다른 사람 보기</ButtonLink></Empty> : <ul className="diary grid grid-cols-2 items-start gap-6 rounded-2xl p-6 sm:grid-cols-3">{posts.map((post) => <li key={post.id}><PostCard post={post} /></li>)}</ul>}
    </Page>
  );
}

function MyQuestions() {
  const questions = useWork((state) => state.questions).filter((item) => item.isMine);
  return (
    <Page title="내 질문" back={home}>
      {questions.length === 0 ? <Empty title="판매자에게 물어본 것이 없어요"><ButtonLink href="/list/all">쇼핑 계속하기</ButtonLink></Empty> : <ul className="border-t-2 border-ink">{questions.map((item) => <li key={item.id} className="border-b border-stone-200 py-4"><Link href={`/products/${item.productId}`} className="font-bold underline underline-offset-4">{findProduct(item.productId)?.name}</Link><p className="mt-1 text-lg">{item.title}</p><p className={item.answer ? "font-bold" : "text-stone-600"}>{item.answer || "답을 기다리고 있어요"}</p></li>)}</ul>}
    </Page>
  );
}

function Memories() {
  const { data, error } = useMemories();
  const forget = useForget();
  if (!data) return <Page title="껄룩이가 기억하는 취향" back={home}>{error && <p>{error.message}</p>}</Page>;
  return (
    <Page title="껄룩이가 기억하는 취향" back={home}>
      {data.items.length === 0 ? <Empty title="아직 기억하는 취향이 없어요"><p>껄룩이에게 “치마는 안 입어요”처럼 말하고 “기억해 줘”를 눌러 보세요.</p></Empty> : <ul className="border-t-2 border-ink">{data.items.map(({ id, text, likes }) => <li key={id} className="flex items-center gap-4 border-b border-stone-200 py-4"><span className="min-w-0 flex-1"><b className="block text-lg">{text}</b><span className="text-stone-600">{likes ? "먼저 보여 드려요" : "다른 옷부터 보여 드려요"}</span></span><button type="button" aria-label={`“${text}” 지우기`} disabled={forget.isPending} onClick={() => forget.mutate(id)} className="min-h-11 underline underline-offset-4">지우기</button></li>)}</ul>}
      {forget.error && <p role="alert" className="mt-3 font-bold">지우지 못했어요. {forget.error.message}</p>}
    </Page>
  );
}

const sections: Record<string, (props: { member: Member }) => ReactNode> = { orders: Orders, friends: Friends, coupons: CouponsPart, pay: Pay, repairs: Repairs, gifts: Gifts, reviews: MyReviews, ...(showLooklog && { posts: MyPosts }), questions: MyQuestions, memories: Memories };

export function MePage({ section }: { section?: string }) {
  const Section = (section && sections[section]) || Hub;
  return <MemberOnly path={section ? `/me/${section}` : "/me"}>{(member) => <Section member={member} />}</MemberOnly>;
}
