"use client";
import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { tellUnready } from "./notice";
import { quiet, sunButton } from "./order-parts";
import { body, clothes, goodPoints, mainLook, reportDate, sampleNote, stars, type StylePhoto, subLooks, testCount } from "./sample-style";
import { TopBar } from "./shell";
import { KeyClothes, StyleImage, useReportName, wallStyle } from "./style-parts";

const pill = "press inline-flex h-12.5 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[17px] font-bold max-lg:w-full lg:h-11.5";
const linePill = `${pill} border-[1.5px] border-ink bg-white text-ink hover:bg-[#f2f2f2]`;

/** 요약의 칸 하나. children은 제목 아래의 내용이고, end는 칸의 맨 아래에 붙는 단추다. */
function Box({ label, title, note, end, isWall, className = "border-ink/12 bg-white", children }: { label: string; title: string; note?: string; end?: ReactNode; isWall?: boolean; className?: string; children: ReactNode }) {
  return (
    <section aria-label={label} style={isWall ? { ...wallStyle("pink"), backgroundOrigin: "border-box" } : undefined} className={`flex min-w-0 flex-col gap-4 rounded-2xl border p-5 lg:gap-4.5 lg:p-6 ${isWall ? "border-transparent" : className}`}>
      <div><p className={isWall ? "" : quiet}>{label}</p><h3 className="text-[25px] font-bold leading-[1.35] tracking-[-0.06em] lg:text-[29px] lg:tracking-[-0.04em]">{title}</h3>{note && <p className="mt-0.5 text-[17px]">{note}</p>}</div>
      {children}
      {end && <div className="mt-auto flex">{end}</div>}
    </section>
  );
}

const Three = ({ items }: { items: { name: string; text: string; photo: StylePhoto }[] }) => (
  <ul className="grid grid-cols-3 gap-2.5 lg:gap-3">
    {items.map((item) => <li key={item.name} className="min-w-0"><StyleImage photo={item.photo} className="h-31 lg:h-35" /><b className="mt-2 block text-[17px] leading-[1.4] tracking-[-0.04em] lg:text-lg">{item.name}</b><p className={`text-pretty leading-[1.4] ${quiet}`}>{item.text}</p></li>)}
  </ul>
);

/** 임시: 새 스타일 테스트와 체형 촬영(#639의 로그인과 가입)이 합쳐지면 /v2/join/style과 /v2/join/camera로 잇는다. */
const startTest = () => tellUnready("스타일 테스트는");
const startCamera = () => tellUnready("체형 촬영은");

const testAgain = <button type="button" onClick={startTest} className={linePill}><RotateCcw size={18} />스타일 테스트 다시 하기</button>;

const LookCounts = () => (
  <Box label="끌린 룩" title={mainLook.name} end={testAgain}>
    <div>
      <p className={quiet}>스타일 테스트에서 고른 횟수</p>
      <ul>
        {[mainLook, ...subLooks].map(({ name, count, color }) => (
          <li key={name} className="grid grid-cols-[78px_minmax(0,1fr)_34px] items-center gap-2.5 border-b border-ink/12 py-3 text-[17px] lg:grid-cols-[90px_minmax(0,1fr)_36px] lg:gap-3">
            <b>{name}</b><span aria-hidden className="h-3 overflow-hidden rounded-full bg-[#f2f2f2]"><span className="block h-full rounded-full" style={{ width: `${(count / testCount) * 100}%`, background: color }} /></span><b className="text-right">{count}번</b>
          </li>
        ))}
      </ul>
    </div>
  </Box>
);

const MyBody = () => (
  <Box label="내 체형" title={body.name} isWall end={<button type="button" onClick={startCamera} className={`${linePill} border-white`}><RotateCcw size={18} />체형 촬영 다시 하기</button>}>
    <div className="flex items-center gap-6">
      <img src={body.figure.src} alt={body.figure.alt} className="h-56.5 w-auto shrink-0 drop-shadow-[12px_8px_12px_#00000030]" />
      <div className="min-w-0 flex-1"><p>내 체형의 좋은 점</p><ul>{goodPoints.map(({ name }) => <li key={name} className="border-b border-ink/20 py-2 text-lg font-bold">{name}</li>)}</ul></div>
    </div>
  </Box>
);

const MyClothes = () => <Box label="어울리는 옷" title={clothes.title} end={<button type="button" onClick={() => tellUnready("어울리는 상품은")} className={`${pill} bg-ink text-white`}>어울리는 상품 보기</button>}><Three items={clothes.items} /></Box>;
const MyStars = () => <Box label="같은 체형의 연예인" title={stars.title}><Three items={stars.items} /></Box>;

/** 스타일 테스트만 한 손님에게는 끌린 룩을 넓게 풀어서 보여 준다. */
const LookDetail = () => (
  <section aria-label="끌린 룩" className="flex min-w-0 flex-col gap-4 rounded-2xl border border-ink/12 bg-white p-5 lg:gap-4.5 lg:p-6 @min-[700px]:col-span-2">
    <div className="grid items-center gap-4.5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-9">
      <StyleImage photo={mainLook.photo} className="h-80 lg:h-85" />
      <div className="text-[17px] leading-[1.65] text-[#3d3730]">
        <p className={`leading-normal ${quiet}`}>끌린 룩, 여덟 번 중 네 번</p>
        <h3 className="mb-2 text-[28px] font-bold leading-[1.35] tracking-[-0.04em] text-ink lg:text-[34px]">{mainLook.name}</h3>
        <p>{mainLook.texts.join(" ")}</p><KeyClothes className="mt-3">{mainLook.clothes}</KeyClothes>
      </div>
    </div>
    <div className="border-t border-ink/12 pt-5">
      <h4 className="text-xl font-bold tracking-[-0.04em]">이런 룩에도 끌렸어요</h4>
      <ul className="mt-4 grid gap-5 @min-[700px]:grid-cols-2 lg:gap-7">
        {subLooks.map((look) => (
          <li key={look.name} className="grid grid-cols-[108px_minmax(0,1fr)] items-center gap-4 lg:grid-cols-[128px_minmax(0,1fr)]">
            <StyleImage photo={look.photo} className="h-37.5 lg:h-42" />
            <div className="leading-normal"><p><b className="mr-2 text-[19px]">{look.name}</b><span className={quiet}>{look.count}번 골랐어요</span></p><p className="mt-1">{look.text}</p><KeyClothes className="mt-1">{look.clothes}</KeyClothes></div>
          </li>
        ))}
      </ul>
    </div>
    <div className="mt-auto flex">{testAgain}</div>
  </section>
);

const Waiting = ({ label, title, note, contents, button, onStart, isWide }: { label: string; title: string; note: string; contents: string; button: string; onStart: () => void; isWide?: boolean }) => (
  <Box label={label} title={title} note={note} className={`border-transparent bg-[#f3f3f4] ${isWide ? "@min-[700px]:col-span-2" : ""}`} end={<button type="button" onClick={onStart} className={`${sunButton} h-14 px-7 max-lg:w-full`}>{button}</button>}>
    <div className="border-t border-ink/15 pt-4"><p className={quiet}>볼 수 있는 내용</p><b className="text-[17px]">{contents}</b></div>
  </Box>
);
const NoTest = () => <Waiting label="끌린 룩" title="스타일 테스트를 하면 볼 수 있어요" note="사진을 여덟 번 고르면 1분 만에 끝나요" contents="끌린 룩, 함께 끌린 룩, 대표 옷" button="스타일 테스트 하기" onStart={startTest} />;
const NoBody = ({ isWide }: { isWide?: boolean }) => <Waiting isWide={isWide} label="내 체형" title="체형을 찍으면 볼 수 있어요" note="전신 사진 두 장으로 어울리는 핏과 사이즈를 알려드려요" contents="내 체형의 좋은 점, 어울리는 옷, 같은 체형의 연예인" button="체형 촬영하기" onStart={startCamera} />;

/** 새 디자인의 내 스타일. 아직 모양만 있다. 손님이 어디까지 했는지도 주소(done)로 고른다(docs/specs/web-v2.md의 "내 스타일"). */
export function StylePage() {
  const done = useSearchParams().get("done");
  const title = useReportName();
  const isAll = done !== "test" && done !== "body" && done !== "none";
  return (
    <>
      <TopBar title="내 스타일" />
      <div className="@container px-4 pb-10 pt-4 lg:px-14 lg:pb-12 lg:pt-9">
        <h1 className="sr-only max-lg:hidden">내 스타일</h1>
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
          <div><h2 className="text-[27px] font-bold leading-[1.35] tracking-[-0.05em] lg:text-[34px]">{title}</h2><p className={`text-[17px] ${quiet}`}>{done === "none" ? "아래 두 가지를 마치면 리포트가 완성돼요" : `${reportDate} 결과`}</p></div>
          {isAll && <Link href="/v2/style/report" className={linePill}>리포트 자세히 보기</Link>}
        </div>
        {/* 메뉴를 펴면 자리가 줄어서, 창이 아니라 남은 너비로 두 줄로 나눌지 정한다. */}
        <div className="mt-3.5 grid gap-3.5 lg:mt-6 lg:gap-5 @min-[700px]:grid-cols-2">
          {done === "test" ? <><LookDetail /><NoBody isWide /></>
            : done === "body" ? <><MyBody /><MyClothes /><MyStars /><NoTest /></>
            : done === "none" ? <><NoTest /><NoBody /></>
            : <><LookCounts /><MyBody /><MyClothes /><MyStars /></>}
        </div>
        <p className={`mt-6 text-[15px] ${quiet}`}>새로 만드는 중인 화면이에요. {sampleNote}</p>
      </div>
    </>
  );
}
