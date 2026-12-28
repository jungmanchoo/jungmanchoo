"use client";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { type KeyboardEvent, type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box3, DoubleSide, Group, type Material, type Mesh, type Object3D, type PerspectiveCamera, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { ModelFiles } from "@/api/contract";
import { useAutoMove } from "@/features/shell/auto-move";

const RADIANS_PER_PX = 0.012;
const KEY_STEP = Math.PI / 12;
/** 몸의 위아래와 옆에 남기는 자리 */
const MARGIN = 1.06;
/** 저절로 한 바퀴 도는 데 걸리는 시간(초) */
const SPIN_SECONDS = 24;
/** 멈췄다 다시 돌 때 delta가 커도 한 번에 확 돌지 않게 자른다(초) */
const MAX_SPIN_STEP = 0.1;

/** 한 겹인 옷감의 안쪽도 보이게 한다. */
const bothSides = { side: DoubleSide };
/** 몸과 거의 붙은 곳에서는 옷이 앞에 보이게 한다. */
const aheadOfBody = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };

/** 몸과 옷은 같은 자리를 기준으로 만든 파일이라 그대로 겹친다. 옷 파일에 몸이 함께 들어 있으면 body가 없다. */
function dress(garment: Object3D, body?: Object3D) {
  // 몸이 함께 든 파일에 aheadOfBody를 쓰면 몸까지 앞으로 나와서 옷 위로 비친다.
  const change = body ? { ...bothSides, ...aheadOfBody } : bothSides;
  const asCloth = (material: Material) => Object.assign(material.clone(), change);
  // 두 사이즈가 같은 몸 파일을 함께 쓴다. 한 물체는 한 화면에만 들어갈 수 있어서 베껴 쓴다.
  const cloth = clone(garment);
  cloth.traverse((part) => {
    const mesh = part as Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(asCloth) : asCloth(mesh.material);
  });
  return body ? new Group().add(clone(body), cloth) : cloth;
}

const urlsOf = ({ garmentUrl, bodyUrl }: ModelFiles) => (bodyUrl ? [garmentUrl, bodyUrl] : [garmentUrl]);
/** useLoader는 받지 못한 것도 기억한다. */
export const forget = (files: ModelFiles) => useLoader.clear(GLTFLoader, urlsOf(files));

function Dressed({ files, angle, spinning }: { files: ModelFiles; angle: number; spinning: boolean }) {
  const [garment, body] = useLoader(GLTFLoader, urlsOf(files));
  const model = useMemo(() => dress(garment.scene, body?.scene), [garment, body]);
  const box = useMemo(() => new Box3().setFromObject(model), [model]);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const { width, height } = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const spinner = useRef<Group>(null);

  // 각도를 React state에 두면 매 프레임 리포트 전체가 다시 그려지므로 group의 회전에 직접 더한다.
  useFrame((_, delta) => {
    if (!spinning || !spinner.current) return;
    spinner.current.rotation.y += (Math.min(delta, MAX_SPIN_STEP) * Math.PI * 2) / SPIN_SECONDS;
    invalidate();
  });
  // 멈췄다가 다시 돌기 시작할 때 한 프레임을 그려 달라고 깨운다.
  useEffect(() => { if (spinning) invalidate(); }, [spinning, invalidate]);

  // 돌려도 잘리지 않게, 가장 넓은 쪽을 기준으로 물러선다.
  useLayoutEffect(() => {
    const middle = box.getCenter(new Vector3());
    const reach = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
    const half = Math.max((box.max.y - box.min.y) / 2, reach / (width / height)) * MARGIN;
    camera.position.set(0, middle.y, half / Math.tan((camera.fov * Math.PI) / 360) + reach);
    camera.lookAt(0, middle.y, 0);
    invalidate();
  }, [box, camera, width, height, invalidate]);

  return <group rotation-y={angle}><group ref={spinner}><primitive object={model} /></group></group>;
}

/** 옷을 입은 몸을 3D 파일(GLB)로 보여 준다. 옆으로 끌거나 왼쪽, 오른쪽 방향키를 누르면 돈다. */
export default function WornModel({ files, angle, onTurn, label, className = "", spins = false }: {
  files: ModelFiles;
  /** 돌린 각도(라디안). 두 사이즈를 같은 쪽에서 견주도록 부르는 쪽이 가지고 있는다. */
  angle: number;
  onTurn: (by: number) => void;
  label: string;
  className?: string;
  /** 참이면 손님이 만지지 않고 끌지 않았을 때 몸이 저절로 돈다. */
  spins?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canMove = useAutoMove(box);
  const [turned, setTurned] = useState(false);
  const downX = useRef<number | null>(null);
  const lastX = useRef<number | null>(null);
  const grab = (event: PointerEvent<HTMLDivElement>) => { event.currentTarget.setPointerCapture(event.pointerId); downX.current = event.clientX; lastX.current = event.clientX; };
  const drag = (event: PointerEvent) => {
    if (lastX.current === null) return;
    onTurn((event.clientX - lastX.current) * RADIANS_PER_PX);
    lastX.current = event.clientX;
  };
  const drop = (event: PointerEvent) => {
    if (downX.current !== null && event.clientX !== downX.current) setTurned(true);
    downX.current = null;
    lastX.current = null;
  };
  // 휴대폰에서 위아래로 넘기다 취소된 것은 돌린 것이 아니다.
  const cancel = () => { downX.current = null; lastX.current = null; };
  const turnByKey = (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    onTurn(event.key === "ArrowLeft" ? -KEY_STEP : KEY_STEP);
  };
  return (
    // 휴대폰에서 위아래로 밀면 화면이 그대로 움직인다.
    <div ref={box} role="img" aria-label={`${label}. 왼쪽, 오른쪽 방향키로 돌려 볼 수 있어요.`} tabIndex={0} onKeyDown={turnByKey}
      onPointerDown={grab} onPointerMove={drag} onPointerUp={drop} onPointerCancel={cancel} className={`cursor-grab touch-pan-y select-none active:cursor-grabbing ${className}`}>
      {/* 움직일 때만 다시 그려서 배터리를 아낀다. */}
      <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: 26, near: 0.1, far: 30 }}>
        <hemisphereLight args={[0xffffff, 0x8a8f99, 2.2]} />
        <directionalLight position={[2, 4, 4]} intensity={2} />
        <Dressed files={files} angle={angle} spinning={spins && canMove && !turned} />
      </Canvas>
    </div>
  );
}
