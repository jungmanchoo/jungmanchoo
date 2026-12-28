"use client";
import { Rotate3d } from "lucide-react";
import { Component, lazy, type ReactNode, Suspense } from "react";
import type { ModelFiles, ProductModel } from "@/api/contract";

const load = () => import("./worn-model");
/** 3D를 그리는 코드는 커서, 3D 파일이 있는 옷을 볼 때만 받는다. next/dynamic은 안에 빈 Suspense를 두어서, 받는 동안 instead가 나오지 않는다. */
const WornModel = lazy(load);

/** 3D 파일을 받지 못했거나 3D를 그릴 수 없는 브라우저면 대신할 그림을 보여 준다. */
class IfBroken extends Component<{ files: ModelFiles; instead: ReactNode; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  /** 실패한 것을 잊어야 화면에 다시 왔을 때 파일을 다시 받는다. */
  componentDidCatch() { void load().then(({ forget }) => forget(this.props.files)).catch(() => {}); }
  render() { return this.state.broken ? this.props.instead : this.props.children; }
}

/** 옷을 입은 모습. 3D 파일이 있으면 3D로, 없거나 아직 받는 중이면 instead를 보여 준다. */
export function WornView({ model, instead, className, caption = (heightCm: number) => `비슷한 체형(키 ${heightCm}cm)에 입힌 모습`, ...view }: {
  model: ProductModel | undefined;
  instead: ReactNode;
  angle: number;
  onTurn: (by: number) => void;
  label: string;
  className?: string;
  /** 3D 아래에 적는 말. 체형의 키를 받는다. */
  caption?: (heightCm: number) => string;
  /** 참이면 손님이 만지지 않을 때 몸이 저절로 돈다. */
  spins?: boolean;
}) {
  if (!model?.files) return instead;
  return (
    <IfBroken key={model.files.garmentUrl} files={model.files} instead={instead}>
      <Suspense fallback={instead}>
        <WornModel files={model.files} className={className} {...view} />
        {/* 손님의 몸이 아니므로 누구에게 입혔는지 적는다. */}
        <p className="mt-1 text-center text-sm text-stone-600"><Rotate3d aria-hidden size={16} className="mr-1 inline align-[-3px]" />{caption(model.presetBody.heightCm)}</p>
      </Suspense>
    </IfBroken>
  );
}
