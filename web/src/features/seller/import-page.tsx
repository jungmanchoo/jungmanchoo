"use client";
import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { won } from "@/features/catalog/sample-products";
import { Page } from "@/features/shell/parts";
import { Button, ButtonLink } from "@/features/shell/ui";
import { priceOf, toProduct } from "./draft-rules";
import { readSite, siteProblem } from "./sample-seller-data";
import { SellerGate } from "./seller-gate";
import type { BatchItem } from "./seller-types";
import { useWork } from "./work-store";

/** 관리자 계정을 연결하면 재고까지 받고, 코드로 확인하면 손님에게 보이는 값만 읽는다. */
const ways = {
  account: { title: "쇼핑몰 관리자 계정 연결", text: "가격과 재고까지 가져와요." },
  code: { title: "확인 코드 넣기", text: "사이트에 코드 한 줄을 넣어요. 재고는 직접 적어요." },
} as const;
type Way = keyof typeof ways;

const unopened = { title: "사이트를 열지 못했어요", text: "주소가 맞는지, 사이트가 지금 열리는지 확인해 주세요." };
const noClothes = { title: "사이트에서 옷을 찾지 못했어요", text: "옷이 올라와 있는 주소인지 확인해 주세요." };
const unproven: Record<Way, typeof unopened> = {
  account: { title: "계정을 연결하지 못했어요", text: "이 사이트의 관리자 계정인지 확인하고 다시 연결해 주세요." },
  code: { title: "확인 코드를 찾지 못했어요", text: "코드를 넣고 사이트에 저장했는지 확인해 주세요." },
};

const isAddress = (text: string) => /^(https?:\/\/)?([\p{L}\d-]+\.)+\p{L}{2,}(:\d+)?(\/\S*)?$/iu.test(text.trim());
const hostOf = (text: string) => text.trim().replace(/^https?:\/\//i, "").split("/")[0].toLowerCase();
/** 가게와 사이트마다 다른 값. 서버가 생기면 서버가 만들어 준다. */
const siteKey = (shopName: string, host: string) => [...`${shopName}${host}`].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 7).toString(36);
const codeOf = (shopName: string, host: string) => `<meta name="takealook" content="${siteKey(shopName, host)}">`;

function Import() {
  const router = useRouter();
  const { shop, batch, listings, setBatch } = useWork();
  const [step, setStep] = useState<"address" | "owner" | "pick" | "closed" | "unproven" | "empty">("address");
  const [address, setAddress] = useState("");
  const [tried, setTried] = useState(false);
  const [way, setWay] = useState<Way>("account");
  const [copied, setCopied] = useState(false);
  const [found, setFound] = useState<BatchItem[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [stock, setStock] = useState("");
  const [canUsePhotos, setCanUsePhotos] = useState(false);
  const host = hostOf(address);
  /** 이미 올렸거나 올리다 만 옷은 다시 가져오지 않는다. */
  const read = () => {
    const problem = siteProblem(host);
    if (problem) return go(problem);
    const known = new Set([...listings.map(({ id }) => id), ...batch.map(({ draft }) => draft.id)]);
    setFound(readSite(siteKey(shop?.name ?? "", host), "10").filter(({ draft }) => !known.has(draft.id)));
    go("pick");
  };
  const go = (next: typeof step) => { setStep(next); window.scrollTo(0, 0); };

  if (step === "address") {
    return (
      <Page narrow title="운영 중인 사이트 주소를 넣어 주세요" back={{ href: "/seller", label: "판매자 홈" }}>
        <form onSubmit={(event) => { event.preventDefault(); setTried(true); if (isAddress(address)) go(siteProblem(host) === "closed" ? "closed" : "owner"); }}>
          <label htmlFor="site-address" className="font-bold">사이트 주소<input id="site-address" inputMode="url" autoComplete="url" placeholder="https://" value={address} onChange={(event) => setAddress(event.target.value)} className="field mt-2" /></label>
          {tried && !isAddress(address) && <span className="error">주소를 다시 확인해 주세요.</span>}
          <div className="mt-8 flex justify-end"><Button type="submit" disabled={!address.trim()}>다음</Button></div>
        </form>
      </Page>
    );
  }
  if (step === "owner") {
    const code = codeOf(shop?.name ?? "", host);
    return (
      <Page narrow title="본인 사이트인지 확인할게요">
        <p className="-mt-4 mb-6 break-all text-lg">{host}</p>
        <div className="grid gap-3">
          {(Object.keys(ways) as Way[]).map((key) => (
            <button key={key} type="button" aria-pressed={way === key} onClick={() => setWay(key)} className="rounded-2xl border-2 border-stone-300 p-5 text-left hover:border-ink aria-pressed:border-ink aria-pressed:bg-sun"><b className="block text-xl">{ways[key].title}</b>{ways[key].text}</button>
          ))}
        </div>
        {way === "code" && (
          <div className="enter mt-6">
            <p className="font-bold">첫 화면의 &lt;head&gt; 안에 넣어 주세요</p>
            <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-stone-100 p-4"><code className="min-w-0 flex-1 break-all">{code}</code>
              <Button tone="line" className="!min-h-11" onClick={() => { void navigator.clipboard?.writeText(code); setCopied(true); }}>{copied ? <Check size={18} /> : <Copy size={18} />}{copied ? "복사 완료" : "복사"}</Button></div>
          </div>
        )}
        <div className="mt-8 flex justify-between gap-3"><Button tone="line" onClick={() => go("address")}>이전</Button><Button onClick={read}>{way === "account" ? "계정 연결" : "확인"}</Button></div>
      </Page>
    );
  }

  if (step !== "pick") {
    const { title, text } = step === "unproven" ? unproven[way] : step === "closed" ? unopened : noClothes;
    return (
      <Page narrow title={title} back={{ href: "/seller", label: "판매자 홈" }}>
        <p className="-mt-4 break-all text-lg font-bold">{host}</p>
        <p className="mt-2 text-lg">{text}</p>
        <div className="mt-8 flex flex-wrap justify-end gap-3"><ButtonLink href="/seller/new" tone="line">다른 방법으로 올리기</ButtonLink><Button onClick={() => go(step === "unproven" ? "owner" : "address")}>{step === "unproven" ? "다시 확인하기" : "주소 고치기"}</Button></div>
      </Page>
    );
  }

  const chosen = found.filter(({ draft }) => !removed.includes(draft.id));
  const needsStock = way === "code";
  const bring = () => {
    setBatch([...chosen.map((item) => (needsStock ? { ...item, draft: { ...item.draft, rows: item.draft.rows.map((row) => ({ ...row, stock: row.stock.map(() => stock) })) } } : item)), ...batch]);
    router.push("/seller/many");
  };
  if (found.length === 0) return <Page title="새로 가져올 옷이 없어요"><p className="mb-6 text-lg">이 사이트의 옷은 모두 가져왔어요.</p><ButtonLink href={batch.length > 0 ? "/seller/many" : "/seller"}>{batch.length > 0 ? "올리다 만 옷 보기" : "판매자 홈으로"}</ButtonLink></Page>;
  return (
    <Page title={`옷 ${found.length}벌을 찾았어요`} action={<Button tone="line" className="!min-h-11" onClick={() => setRemoved(chosen.length ? found.map(({ draft }) => draft.id) : [])}>{chosen.length ? "전체 해제" : "전체 선택"}</Button>}>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {found.map(({ draft }) => {
          const on = !removed.includes(draft.id);
          return (
            <li key={draft.id}><button type="button" aria-pressed={on} onClick={() => setRemoved(on ? [...removed, draft.id] : removed.filter((id) => id !== draft.id))} className={`w-full text-left ${on ? "" : "opacity-50"}`}>
              <span className={`relative block aspect-[4/5] rounded-xl border-2 bg-[#f1efec] p-3 ${on ? "border-ink" : "border-transparent"}`}><ProductPicture product={toProduct(draft, "")} className="size-full" />{on && <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-ink text-white"><Check size={16} /></span>}</span>
              <b className="mt-1.5 block leading-snug">{draft.name}</b>{won(priceOf(draft))}
            </button></li>
          );
        })}
      </ul>
      <div className="sticky bottom-0 z-10 mt-8 flex flex-wrap items-center justify-end gap-x-6 gap-y-3 border-t-2 border-ink bg-white py-4">
        {needsStock && <label htmlFor="site-stock" className="mr-auto flex items-center gap-3 font-bold">사이즈별 재고<input id="site-stock" inputMode="numeric" value={stock} onChange={(event) => setStock(event.target.value.replace(/\D/g, "").slice(0, 4))} className="field !h-12 !w-24" /></label>}
        <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" checked={canUsePhotos} onChange={(event) => setCanUsePhotos(event.target.checked)} className="size-5 accent-ink" />직접 찍었거나 사용 허락을 받은 사진이에요</label>
        <Button disabled={!chosen.length || !canUsePhotos || (needsStock && !stock)} onClick={bring}>{chosen.length}벌 가져오기</Button>
      </div>
    </Page>
  );
}
export const ImportPage = () => <SellerGate><Import /></SellerGate>;
