import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { body, bodyTypes, clothes, coverPhoto, coverProp, goodPoints, lastLines, lastPhotos, mainLook, moreLooks, reportDate, sampleNote, stars, subLooks, testCount } from "./sample-style";
import { KeyClothes, StyleImage, useReportName, wallStyle } from "./style-parts";

/* 스타일 리포트의 열 장. 글자 크기의 cqw는 메뉴를 뺀 화면의 너비를 따른다. */

const big = "font-black tracking-[-0.055em]";
const title = "text-[31px] font-bold leading-[1.3] tracking-[-0.05em] lg:text-[42px] lg:leading-[1.25]";
const words = "leading-[1.6] text-[#3d3730] lg:text-[17px] lg:leading-[1.65]";
/** 벽 위의 글은 벽에 맞춘 글자색을 쓴다. */
const wallWords = "leading-[1.6] lg:text-[17px] lg:leading-[1.65]";
const side = "px-5 lg:px-18 @min-[1100px]:px-21.5";
/** 사진 없이 가운데에 모으는 장 */
const plain = `flex flex-1 flex-col justify-center py-5 pb-8 lg:py-21 ${side}`;
/** 웹에서 사진과 글을 나란히 두는 장 */
const split = "flex flex-1 flex-col lg:grid";

type PageProps = { onTurn: (page: number) => void };

function Cover({ onTurn }: PageProps) {
  const name = useReportName();
  return (
    <div style={wallStyle("pink")} className={`${split} gap-4.5 px-5 pb-7 pt-3 lg:grid-cols-[minmax(0,1fr)_30%] lg:gap-0 lg:py-9 lg:pl-18 lg:pr-0 @min-[1100px]:pl-21.5`}>
      <div className="contents lg:flex lg:flex-col lg:justify-between lg:gap-9">
        <h2 className={`${big} text-[min(76px,19.5cqw)] leading-[1.04] lg:text-[clamp(64px,12.5cqw,150px)] lg:leading-[1.08]`}>STYLE<br /><span className="block text-right lg:pl-[0.55em] lg:text-left">REPORT</span></h2>
        <div className="order-1 flex items-start gap-7.5 lg:order-none">
          <StyleImage photo={coverProp} className="h-45 w-55 shrink-0 max-lg:hidden" />
          <div className="lg:pr-7.5">
            <p className="text-xl font-bold tracking-[-0.03em] lg:text-[22px]">{name}</p>
            <p className="mt-1 leading-[1.6] lg:mt-3 lg:text-lg lg:leading-[1.75] lg:underline lg:decoration-1 lg:underline-offset-6">{body.cover}</p>
            <p className="mt-1.5 lg:mt-4">{reportDate}</p>
            <p className="text-[15px]">{sampleNote}</p>
          </div>
        </div>
      </div>
      <StyleImage photo={coverPhoto} className="min-h-70 flex-1 lg:min-h-105" />
      <button type="button" onClick={() => onTurn(2)} className="order-2 flex h-12.5 shrink-0 items-center justify-center gap-2 rounded-full bg-ink text-[17px] font-bold text-white lg:hidden">옆으로 밀어서 보기<ArrowRight size={18} /></button>
    </div>
  );
}

const MyType = () => (
  <>
    <div className={`${split} lg:grid-cols-[minmax(0,1fr)_32%]`}>
      <div className={`order-1 pt-5 lg:order-none lg:pb-7 lg:pr-6 lg:pt-19 ${side}`}>
        <h2 className={`${big} text-[min(80px,20.5cqw)] leading-[1.15] lg:text-[clamp(64px,13.2cqw,160px)]`}><span className="block text-[0.4em]">나는</span>{body.name}</h2>
        <p className="mt-4 max-w-140 leading-[1.6] text-[#3d3730] lg:mt-6 lg:text-lg lg:leading-[1.75]">{body.text}</p>
      </div>
      <StyleImage photo={body.photo} className="min-h-62.5 flex-1 lg:min-h-105" />
    </div>
    <ul className={`grid gap-2 pb-8 pt-4 lg:grid-cols-3 lg:gap-5 lg:pb-9 lg:pt-7 ${side}`}>
      {bodyTypes.map(({ name, text }) => {
        const isMine = name === body.name;
        return <li key={name} aria-current={isMine ? "true" : undefined} className={`rounded-[10px] border-[1.5px] px-4 py-2.5 lg:min-h-25 lg:px-5 lg:py-4.5 ${isMine ? "border-ink bg-ink text-white" : "border-ink/25"}`}><b className={`text-lg tracking-[-0.03em] lg:text-xl ${isMine ? "text-sun" : ""}`}>{name}</b><p className="text-pretty leading-normal lg:mt-1">{text}</p></li>;
      })}
    </ul>
  </>
);

/** 넓으면 사람 옆에 글을 두고 줄로 잇는다. 휴대폰이거나 자리가 좁으면 사람 위에 번호를 찍고 글은 아래에 모은다. */
const GoodPoints = () => (
  <div className={plain}>
    <h2 className={title}>내 체형의 좋은 점 <br className="lg:hidden" />네 가지</h2>
    <div className="mt-4.5 grid grid-cols-[minmax(0,1fr)_320px_minmax(0,1fr)] @max-[999px]:hidden">
      {[[0, 2], [1, 3]].map((points, index) => (
        <div key={index} className={`relative ${index ? "order-2" : "text-right"}`}>
          {points.map((at) => { const { name, text, top } = goodPoints[at]; return <div key={name} className={`absolute inset-x-0 ${index ? "pl-3.5" : "pr-3.5"}`} style={{ top }}><b className="text-[21px] leading-7.5 tracking-[-0.03em]">{name}</b><p className="mt-1 text-pretty leading-[1.6] text-[#3d3730]">{text}</p></div>; })}
        </div>
      ))}
      <div className="relative order-1 h-126">
        <div style={wallStyle("pink")} className="absolute inset-x-2.5 inset-y-0 rounded-full" />
        <img src={body.figure.src} alt={body.figure.alt} className="absolute left-1/2 top-2 h-123 w-auto max-w-none -translate-x-1/2" />
        <svg aria-hidden viewBox="0 0 320 504" className="absolute inset-0 size-full fill-none stroke-ink stroke-2"><path d="M0 82h180M0 196h146M320 110H231M320 318H221" />{[[185, 82], [151, 196], [226, 110], [216, 318]].map(([x, y]) => <circle key={y} cx={x} cy={y} r="5" className="fill-sun" />)}</svg>
      </div>
    </div>
    <div className="mt-3.5 @min-[1000px]:hidden">
      <div className="relative mx-auto h-65.5 w-42.5">
        <div style={wallStyle("pink")} className="absolute -inset-x-1.5 inset-y-0 rounded-full" />
        <img src={body.figure.src} alt={body.figure.alt} className="absolute left-1/2 top-1 h-63.5 w-auto max-w-none -translate-x-1/2" />
        {goodPoints.map(({ name, spot }, index) => <span key={name} aria-hidden style={spot} className="absolute grid size-3.5 -translate-1/2 place-items-center rounded-full bg-ink text-[10px] font-bold leading-none text-white">{index + 1}</span>)}
      </div>
      <ol className="mt-3.5">{goodPoints.map(({ name, text }, index) => <li key={name} className="grid grid-cols-[26px_minmax(0,1fr)] gap-2.5 border-t border-ink/12 py-2.5"><span aria-hidden className="grid size-6.25 place-items-center rounded-full bg-ink font-bold leading-none text-white">{index + 1}</span><div><b className="text-lg leading-6.25">{name}</b><p className="text-pretty leading-normal text-[#3d3730]">{text}</p></div></li>)}</ol>
    </div>
  </div>
);

const MyLength = () => (
  <div className={`${split} lg:grid-cols-[39%_minmax(0,1fr)]`}>
    <StyleImage photo={clothes.photo} className="min-h-60 flex-1 lg:min-h-105" />
    <div className="flex flex-col gap-3.5 px-5 pb-8 pt-6 lg:gap-7 lg:pb-9 lg:pl-12 lg:pr-18 lg:pt-21 @min-[1100px]:pr-21.5">
      <h2 className="text-4xl font-bold leading-[1.25] tracking-[-0.055em] lg:text-[clamp(36px,5.3cqw,62px)]">옷 길이만 바꿔도<br />다른 사람</h2>
      <div className={`grid gap-3.5 lg:gap-7 @min-[1000px]:grid-cols-2 ${words}`}>{clothes.texts.map((text) => <p key={text}>{text}</p>)}</div>
      <ul className="grid grid-cols-3 gap-2.5 border-t-2 border-ink pt-4 lg:mt-auto lg:gap-5 lg:pt-6">
        {clothes.items.map((item) => <li key={item.name}><StyleImage photo={item.photo} className="h-29 lg:h-37.5" /><b className="mt-1.5 block text-[17px] leading-[1.4] tracking-[-0.05em] lg:mt-2.5 lg:text-lg">{item.name}</b><p className="text-pretty leading-[1.45] text-[#5c5650]">{item.text}</p></li>)}
      </ul>
    </div>
  </div>
);

const MyStar = () => (
  <div className={`${split} lg:grid-cols-[48%_minmax(0,1fr)]`}>
    <StyleImage photo={stars.main.photo} className="min-h-80 flex-1 lg:min-h-105" />
    <div style={wallStyle("lilac")} className="flex flex-col justify-center gap-4 px-5 pb-8 pt-6 lg:gap-8 lg:py-21 lg:pl-12 lg:pr-18 @min-[1100px]:pr-21.5">
      <h2 className={`${big} whitespace-nowrap text-[min(72px,18.5cqw)] leading-[1.12] lg:text-[clamp(52px,10.3cqw,124px)] lg:leading-[1.2]`}>{stars.main.team}<span className="block text-right">{stars.main.name}</span></h2>
      <div className={`grid gap-2.5 border-t-2 border-ink pt-4 lg:gap-7 lg:pt-6 @min-[1000px]:grid-cols-2 ${wallWords}`}>{stars.main.texts.map((text) => <p key={text}>{text}</p>)}</div>
    </div>
  </div>
);

const TwoWays = () => (
  <div className={plain}>
    <h2 className={title}>체형을 살리는 <br className="lg:hidden" />두 가지 방법</h2>
    <div className="mt-4 grid gap-5.5 lg:mt-8 lg:gap-8 @min-[1000px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <ul className="grid grid-cols-2 gap-3.5 lg:gap-7">{clothes.ways.map((way) => <li key={way.name}><StyleImage photo={way.photo} className="h-53.5 lg:h-82.5" /><b className="mt-2.5 block text-lg leading-[1.35] tracking-[-0.04em] lg:mt-3.5 lg:text-[21px]">{way.name}</b><p className="mt-0.5 leading-normal text-[#3d3730] lg:leading-[1.65]">{way.text}</p></li>)}</ul>
      <section aria-labelledby="other-stars" className="border-t-2 border-ink pt-4.5 @min-[1000px]:border-l-2 @min-[1000px]:border-t-0 @min-[1000px]:pl-8 @min-[1000px]:pt-0">
        <h3 id="other-stars" className="text-[21px] font-bold tracking-[-0.05em] lg:text-2xl">또 다른 {body.name}</h3>
        <ul className="mt-3 grid gap-3 lg:mt-5 lg:gap-5">{stars.others.map((star) => <li key={star.name} className="flex items-center gap-3.5 lg:items-start lg:gap-4"><StyleImage photo={star.photo} className="h-24 w-21 shrink-0 lg:h-42 lg:w-33" /><div><b className="text-lg lg:text-xl">{star.name}</b><p className="leading-normal text-[#3d3730] lg:mt-0.5 lg:leading-[1.65]">{star.text}</p></div></li>)}</ul>
      </section>
    </div>
  </div>
);

/** 한글로 세는 수. 스타일 테스트에서 고르는 여덟 번까지만 있다. */
const counts = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟"];

const MyLook = () => (
  <div className={`${split} lg:grid-cols-[minmax(0,1fr)_42%]`}>
    <div style={wallStyle("green")} className="order-1 flex flex-col justify-center gap-3.5 px-5 pb-8 pt-6 lg:order-none lg:gap-5.5 lg:py-9 lg:pl-18 lg:pr-8 @min-[1100px]:pl-21.5">
      <p className="flex items-end gap-4 lg:gap-7"><span className={`${big} text-[128px] leading-[0.85] lg:text-[clamp(140px,20.4cqw,240px)]`}>{mainLook.count}</span><b className="text-xl leading-[1.4] tracking-[-0.03em] lg:text-[25px]">{counts[testCount]} 번 중<br />{counts[mainLook.count]} 번 골랐어요</b></p>
      <h2 className={`${big} whitespace-nowrap text-[64px] leading-[1.2] lg:text-[clamp(56px,8.6cqw,104px)]`}>{mainLook.name}</h2>
      <div className={`grid gap-3.5 lg:gap-7 @min-[1000px]:grid-cols-2 ${wallWords}`}>{mainLook.texts.map((text) => <p key={text}>{text}</p>)}</div>
      <KeyClothes className={`lg:pt-3 ${wallWords}`}>{mainLook.clothes}</KeyClothes>
    </div>
    <StyleImage photo={mainLook.photo} className="min-h-70 flex-1 lg:min-h-105" />
  </div>
);

const SubLooks = () => (
  <div className={`${plain} gap-6 lg:gap-10`}>
    <ul className="grid gap-6 lg:grid-cols-2 lg:gap-8">
      {subLooks.map((look) => (
        <li key={look.name} className="grid grid-cols-[148px_minmax(0,1fr)] gap-4 lg:gap-5 @min-[1000px]:grid-cols-[minmax(0,250px)_minmax(200px,1fr)]">
          <StyleImage photo={look.photo} className="min-h-65 lg:h-90" />
          <div className="max-lg:self-center">
            <span className={`${big} block text-[88px] leading-[0.9] lg:text-[140px]`} style={{ color: look.numberColor }}>{look.count}<span className="sr-only">번</span></span>
            <h2 className="mt-3 text-[25px] font-bold leading-[1.3] tracking-[-0.04em] lg:mt-4.5 lg:text-[31px]">{look.name}</h2>
            <p className="mt-1 leading-normal text-[#3d3730] lg:mt-2 lg:leading-[1.6]">{look.text}</p>
            <b className="mt-2 block lg:mt-3.5">대표 옷</b><p className="leading-normal text-[#3d3730] lg:leading-[1.6]">{look.clothes}</p>
          </div>
        </li>
      ))}
    </ul>
    <p className={`${title} text-balance max-lg:text-[29px]`}>세 가지 룩을 섞으면 <br className="lg:hidden" />나만의 옷차림이 돼요</p>
  </div>
);

const MoreLooks = () => (
  <div className={plain}>
    <h2 className={title}>이런 룩도 있어요</h2>
    <ul className="mt-4.5 grid gap-4.5 lg:mt-8 lg:grid-cols-3 lg:gap-5 @min-[1000px]:grid-cols-5">
      {moreLooks.map((look, index) => (
        <li key={look.name} className={`grid-cols-[152px_minmax(0,1fr)] items-center gap-4.5 ${index > 2 ? "hidden lg:block" : "grid lg:block"} ${index % 2 ? "@min-[1000px]:pt-11.25" : ""}`}>
          <StyleImage photo={look.photo} className={`h-50 lg:h-70 ${index % 2 ? "@min-[1000px]:h-71.25" : "@min-[1000px]:h-82.5"}`} />
          <div><h3 className="text-[23px] font-bold tracking-[-0.04em] lg:mt-3 lg:text-xl">{look.name}</h3><p className="mt-1 text-pretty leading-normal text-[#5c5650]">{look.text}</p><p className="mt-2 text-pretty leading-normal text-[#3d3730] lg:mt-1.5"><b className="mr-1.5 max-lg:block">대표 옷</b>{look.clothes}</p></div>
        </li>
      ))}
    </ul>
  </div>
);

function LastPage() {
  const name = useReportName();
  const again = "press flex h-14 shrink-0 items-center justify-center rounded-[10px] bg-ink text-[17px] font-bold text-white";
  return (
    <div style={wallStyle("sky")} className={`${split} gap-4 px-5 pb-7 pt-4 lg:grid-cols-[minmax(0,1fr)_31%] lg:gap-10 lg:py-0 lg:pl-18 lg:pr-0 @min-[1100px]:pl-21.5`}>
      <div className="flex flex-col gap-4 lg:gap-8 lg:py-9">
        <p className="text-[17px] font-bold lg:text-lg">{name}</p>
        <h2 className={`${big} text-[50px] leading-[1.2] lg:text-[clamp(48px,8.2cqw,98px)] lg:leading-[1.22]`}>{lastLines.map((line) => <span key={line} className="block">{line}</span>)}</h2>
        <Link href="/v2/style" className={`${again} self-start px-8 max-lg:hidden`}>스타일 리포트 보기</Link>
        <p className="flex gap-4 text-[19px] font-bold lg:mt-auto lg:gap-6 lg:border-t-2 lg:border-ink lg:pt-5 lg:text-[21px]"><span>{body.name}</span><span>{mainLook.name}</span></p>
      </div>
      <div className="flex flex-1 flex-col gap-3 lg:gap-4 lg:pb-9">
        <StyleImage photo={lastPhotos.main} className="min-h-50 flex-1 lg:min-h-85" />
        <div className="grid grid-cols-2 gap-3 lg:gap-4">{lastPhotos.side.map((photo) => <StyleImage key={photo.src} photo={photo} className="h-25 lg:h-52.5" />)}</div>
      </div>
      <Link href="/v2/style" className={`${again} lg:hidden`}>스타일 리포트 보기</Link>
    </div>
  );
}

export const reportPages: ((props: PageProps) => React.ReactNode)[] = [Cover, MyType, GoodPoints, MyLength, MyStar, TwoWays, MyLook, SubLooks, MoreLooks, LastPage];
