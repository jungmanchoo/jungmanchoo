"use client";
import { useRouter } from "next/navigation";
import { lineButton, PhoneBar, quiet, sunButton } from "./order-parts";
import { styleResult, useJoining } from "./sample-account";
import { TopBar } from "./shell";

const Clothes = ({ children }: { children: string }) => <p><b className="mr-2.5">대표 옷</b>{children}</p>;

/** 새 디자인의 스타일 결과. 모양만 있다. 명세는 docs/specs/web-v2.md의 "가입한 뒤" */
export function StyleResultPage() {
  const router = useRouter();
  const hasBody = useJoining((state) => state.hasBody);
  const { count, name, photo, text, clothes, others } = styleResult;
  // 체형 정보를 건너뛴 손님에게는 이때 다시 묻는다.
  const buttons = <><button type="button" onClick={() => router.push("/v2")} className={`${lineButton} h-14 shrink-0 px-4.5`}>나중에 하기</button><button type="button" onClick={() => router.push(hasBody ? "/v2/join/camera" : "/v2/join/body?next=camera")} className={`${sunButton} press h-14 flex-1 lg:w-50`}>체형 촬영하기</button></>;
  const why = "체형을 찍으면 내 몸에 맞는 룩을 골라드려요", again = "이 결과는 내 스타일에서 다시 볼 수 있어요";
  return (
    <>
      <TopBar title="스타일 테스트" hasCart={false} />
      <div className="flex flex-col px-5 pb-40 pt-5 lg:min-h-dvh lg:px-14 lg:py-12">
        <div className="enter mx-auto w-full max-w-230 lg:my-auto">
          <p className="mb-5 rounded-[14px] bg-ink/6 px-4 py-3 text-[15px]">예시 결과예요. 무엇을 골라도 같은 결과가 나와요.</p>
          <div className="items-center gap-9 lg:grid lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
            <img src={photo} alt={`${name} 옷차림`} className="h-80 w-full rounded-2xl object-cover lg:h-85" />
            <div className="max-lg:mt-4.5">
              <p className={quiet}>{count}</p>
              <h2 className="text-[26px] font-bold leading-10 tracking-[-0.04em] lg:text-[34px] lg:leading-12">내 스타일은 {name}</h2>
              <p className={`mb-3.5 mt-3 leading-7 ${quiet}`}>{text}</p>
              <Clothes>{clothes}</Clothes>
            </div>
          </div>
          <section aria-labelledby="other-styles" className="mt-7 border-t border-ink/12 pt-6">
            <h2 id="other-styles" className="text-lg font-bold tracking-[-0.03em]">이런 룩에도 끌렸어요</h2>
            <ul className="mt-4 grid gap-5 lg:grid-cols-2 lg:gap-7">
              {others.map((other) => (
                <li key={other.name} className="grid grid-cols-[108px_minmax(0,1fr)] items-center gap-4 lg:grid-cols-[128px_minmax(0,1fr)]">
                  <img src={other.photo} alt={`${other.name} 옷차림`} className="h-37.5 w-full rounded-xl object-cover lg:h-42" />
                  <div><p><b className="mr-2 text-lg">{other.name}</b><span className={`text-[15px] ${quiet}`}>{other.count}</span></p><p className={`mb-2 mt-1 text-[15px] ${quiet}`}>{other.text}</p><div className="text-[15px]"><Clothes>{other.clothes}</Clothes></div></div>
                </li>
              ))}
            </ul>
          </section>
          <p className={`mt-6 text-[15px] lg:hidden ${quiet}`}>{again}</p>
          <div className="mt-7 flex items-center justify-between gap-4 rounded-2xl bg-ink/6 px-6 py-5 max-lg:hidden"><div><b className="block text-[17px]">{why}</b><span className={quiet}>{again}</span></div><div className="flex gap-2">{buttons}</div></div>
        </div>
      </div>
      <PhoneBar><p className="mb-2.5 text-center font-medium">{why}</p><div className="flex gap-2">{buttons}</div></PhoneBar>
    </>
  );
}
