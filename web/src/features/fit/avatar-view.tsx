"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "@/features/shell/ui";
import type { Garment3d } from "./dress-up";
import type { Room } from "./scene";

/** 나란히 선 아바타들. 하나를 돌리면 나머지도 같이 돈다. */
export type AvatarGroup = { frames: Set<HTMLIFrameElement>; turned: { view: number[]; look: number[] } | null };

/** 하의는 lower에 함께 넣는다. 하의만 입으면 그 하의가 wearing이다. */
export type Wearing = Garment3d & { lower?: Garment3d | null };
/** 동작의 이름. 고를 수 있는 것은 scene.ts의 actGroups에 있다. */
export type Pose = string;

/** 이만큼 기다려도 안 나오면 못 불러온 것으로 본다. 느린 컴퓨터에서 8초쯤 걸려서 넉넉히 잡은 임시 값 */
const WAIT_MS = 45_000;

/** 전에 본 모습. 같은 옷과 장소를 다시 열면 3D가 준비되는 동안 먼저 보여 준다. 이 탭을 닫으면 사라진다. */
const SHOTS = "avatar-shots", SHOT_MAX = 16;
/** 옷이 몸에 내려앉은 다음에 찍는다. 임시 값 */
const SHOT_AFTER_MS = 2500;
const shotsKept = (): [string, string][] => { try { return JSON.parse(sessionStorage.getItem(SHOTS) ?? "[]"); } catch { return []; } };
const keepShot = (key: string, picture: string) => { try { sessionStorage.setItem(SHOTS, JSON.stringify([[key, picture], ...shotsKept().filter(([old]) => old !== key)].slice(0, SHOT_MAX))); } catch { /* 저장할 자리가 없으면 사진 없이 연다 */ } };

const send = (frame: HTMLIFrameElement | null, message: object) => frame?.contentWindow?.postMessage(message, window.location.origin);

const feelOf = (hasFeel: boolean, hasSpace: boolean, hidesNumbers: boolean) => ({ kind: hasFeel ? "many" : "", kinds: hasFeel ? ["press", "stretch", "pull", "touch"] : [], slice: hasFeel, space: hasSpace, detail: (hasFeel || hasSpace) && !hidesNumbers });

/** 움직임을 줄여 달라고 설정한 손님인지 */
const isCalm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 걸어 나와 한 바퀴 돌고 서기까지 걸리는 시간 */
const SHOW_MS = 8500;

/** 처음 여는 주소. 옷이 없으면 기본옷을 입은 몸을 보여 준다(bare). */
const addressOf = (bodyId: string, wearing: Wearing | null, isStage: boolean) => `/fitting/webcam_tryon.html?${new URLSearchParams({
  embed: "", shop: "", ...(isStage && { studio: "", ...(isCalm() ? {} : { sew: "" }) }), body: bodyId,
  ...(wearing ? { product: wearing.garment, size: wearing.size, ...(wearing.lower && { other: wearing.lower.garment, os: wearing.lower.size }) } : { bare: "" }),
})}`;

/**
 * 3D 아바타 하나. 그리는 일은 public/fitting/webcam_tryon.html이 하고, 여기서는 그 화면을 배경 없이(shop) 끼워 넣는다.
 * wearing이 null이면 옷 없이 몸만 보여 준다. 같은 몸이 옷만 바꿔 입을 때는 화면을 새로 열지 않아서 빠르고, 돌려 둔 방향이 그대로다.
 */
export function AvatarView({ bodyId, wearing, pose = "stand", room = null, isGlowing = false, label, group, className, onPairFail, onShown, hasFeel = false, hasSpace = false, hidesNumbers = false, isStage = false }: { /** 촬영장 배경에 세운다. 옷본 조각이 몸에 붙는 모습부터 보여 주고, 다 입으면 걸어 나와 한 바퀴 돈다 */ isStage?: boolean;  /** 아바타가 손님과 다른 체형이면 둘레 숫자를 숨긴다. 옆에 적은 손님의 핏과 다른 말을 하기 때문이다 */ hidesNumbers?: boolean; /** 착용감의 색과 치수, 단면을 보여 준다 */ hasFeel?: boolean; /** 옷을 비치게 해서 몸과 옷 사이의 여유를 보여 준다 */ hasSpace?: boolean; /** 아바타가 나왔거나 못 불러왔을 때 부른다 */ onShown?: () => void; /** 함께 입힌 옷 때문에 못 불러왔을 수 있을 때 부른다. 부르는 쪽이 그 옷을 빼면 화면을 새로 연다 */ onPairFail?: () => void; /** 뒤에 세울 3D 장소. 없으면 배경을 비워 둔다 */ room?: Room | null; /** 뒤에서 빛을 비춘 모습 */ isGlowing?: boolean; bodyId: string; wearing: Wearing | null; pose?: Pose; label: string; group: RefObject<AvatarGroup>; className: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "changing" | "failed">("loading");
  const [tries, setTries] = useState(0);
  const late = useRef<ReturnType<typeof setTimeout>>(undefined);
  const now = addressOf(bodyId, wearing, isStage);
  // 몸이 바뀌거나 옷을 모두 벗고 입을 때만 화면을 새로 연다.
  const place = `${bodyId} ${!wearing} ${tries}`;
  const [opened, setOpened] = useState({ place, src: now });
  if (opened.place !== place) setOpened({ place, src: now });
  const { src } = opened;
  /** 화면이 지금 입고 있는 옷 */
  const worn = useRef(src);
  const showing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ wearing, pose, room, isGlowing, now, onPairFail, onShown, hasFeel, hasSpace, hidesNumbers });
  useEffect(() => { latest.current = { wearing, pose, room, isGlowing, now, onPairFail, onShown, hasFeel, hasSpace, hidesNumbers }; });

  useEffect(() => {
    const own = frame.current;
    if (!own) return;
    const all = group.current;
    worn.current = src;
    setState("loading");
    all.frames.add(own);
    late.current = setTimeout(() => setState("failed"), WAIT_MS);
    const listen = ({ origin, source, data }: MessageEvent) => {
      if (origin !== window.location.origin || source !== own.contentWindow || !data) return;
      if (data.fail) {
        clearTimeout(late.current);
        const { onPairFail, now } = latest.current;
        // 함께 입힌 옷을 빼고 한 번 더 연다. 나란히 선 다른 아바타가 먼저 뺐으면 주소가 이미 바뀌어 있다
        if (onPairFail || worn.current !== now) { onPairFail?.(); setState("loading"); setTries((count) => count + 1); } else { setState("failed"); latest.current.onShown?.(); }
      }
      if (data.ready) {
        clearTimeout(late.current);
        send(own, { room: latest.current.room ?? "", act: latest.current.pose, glow: latest.current.isGlowing, ...feelOf(latest.current.hasFeel, latest.current.hasSpace, latest.current.hidesNumbers), ...all.turned });
        if (isStage && latest.current.wearing) send(own, { sew: 1 });
        setState("ready");
        latest.current.onShown?.();
      }
      if (data.sewn) {
        send(own, { act: "show" });
        clearTimeout(showing.current);
        showing.current = setTimeout(() => send(own, { act: latest.current.pose }), SHOW_MS);
      }
      if (data.view && data.look) {
        all.turned = { view: data.view, look: data.look };
        for (const other of all.frames) if (other !== own) send(other, all.turned);
      }
    };
    window.addEventListener("message", listen);
    return () => { clearTimeout(late.current); clearTimeout(showing.current); window.removeEventListener("message", listen); all.frames.delete(own); };
  }, [src, tries, group, isStage]);

  const isOpen = state === "ready" || state === "changing";
  const shotKey = `${now} ${room ?? ""} ${isGlowing}`;
  const [picture, setPicture] = useState<string>();
  // 서버에서 그릴 때는 저장한 사진을 읽을 수 없어서, 화면이 열린 다음에 찾는다.
  useEffect(() => { if (state === "loading" && !isStage) setPicture(shotsKept().find(([key]) => key === shotKey)?.[1]); }, [state, shotKey, isStage]);
  useEffect(() => {
    // 무대에서는 아직 옷본 조각이 날아오는 중이라 찍지 않는다.
    if (state !== "ready" || isStage) return;
    const timer = setTimeout(() => send(frame.current, { shot: shotKey }), SHOT_AFTER_MS);
    const listen = ({ origin, source, data }: MessageEvent) => { if (origin === window.location.origin && source === frame.current?.contentWindow && data?.picture) keepShot(data.shot, data.picture); };
    window.addEventListener("message", listen);
    return () => { clearTimeout(timer); window.removeEventListener("message", listen); };
  }, [state, shotKey, isStage]);
  useEffect(() => {
    const { wearing } = latest.current;
    if (!isOpen || !wearing || worn.current === now) return;
    worn.current = now;
    setState("changing");
    clearTimeout(late.current);
    late.current = setTimeout(() => setState("failed"), WAIT_MS);
    send(frame.current, { item: { id: wearing.garment, size: wearing.size, other: wearing.lower?.garment, os: wearing.lower?.size } });
  }, [now, isOpen]);
  useEffect(() => { if (isOpen) send(frame.current, { act: pose }); }, [pose, isOpen]);

  useEffect(() => { if (isOpen) send(frame.current, { room: room ?? "" }); }, [room, isOpen]);

  useEffect(() => { if (isOpen) send(frame.current, { glow: isGlowing }); }, [isGlowing, isOpen]);

  useEffect(() => { if (isOpen) send(frame.current, feelOf(hasFeel, hasSpace, hidesNumbers)); }, [hasFeel, hasSpace, hidesNumbers, isOpen]);

  // 화면 밖에 있는 동안은 그리기를 쉰다.
  useEffect(() => {
    const own = frame.current;
    if (!isOpen || !own) return;
    const watch = new IntersectionObserver(([entry]) => send(own, { rest: !entry.isIntersecting }));
    watch.observe(own);
    return () => watch.disconnect();
  }, [isOpen, src]);

  return (
    <div className={`relative ${className}`}>
      {state === "failed"
        ? <div role="alert" className="grid h-full place-content-center justify-items-center gap-3 text-center"><p>3D 아바타를 불러오지 못했어요.</p><Button tone="line" onClick={() => { setState("loading"); setTries((count) => count + 1); }}>다시 불러오기</Button></div>
        : <>
          <iframe key={`${src} ${tries}`} ref={frame} src={src} title={label} className={`size-full transition-opacity duration-300 ${state === "ready" ? "" : state === "changing" ? "opacity-40" : "opacity-0"}`} />
          {state === "loading" && picture && <img src={picture} alt="" className="pointer-events-none absolute inset-0 size-full object-cover" />}
          {state !== "ready" && <p role="status" className={state === "loading" && picture ? "sr-only" : "pointer-events-none absolute inset-0 grid animate-pulse place-items-center text-center text-stone-600 motion-reduce:animate-none"}>{state === "loading" ? "3D 아바타를 불러오는 중" : "갈아입는 중"}</p>}
        </>}
    </div>
  );
}
