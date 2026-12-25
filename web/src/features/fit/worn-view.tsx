"use client";
import { Rotate3d } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, type ReactNode, Suspense } from "react";
import type { ProductModel } from "@/api/contract";

/** 3D를 그리는 코드는 커서, 3D 파일이 있는 옷을 볼 때만 받는다. */
const WornModel = dynamic(() => import("./worn-model"), { ssr: false });

/** 3D 파일을 받지 못했거나 3D를 그릴 수 없는 브라우저면 대신할 그림을 보여 준다. */
class IfBroken extends Component<{ instead: ReactNode; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? this.props.instead : this.props.children; }
}

/** 옷을 입은 모습. 3D 파일이 있으면 3D로, 없거나 아직 받는 중이면 instead를 보여 준다. */
export function WornView({ model, instead, className, ...view }: {
  model: ProductModel | undefined;
  instead: ReactNode;
  angle: number;
  onTurn: (by: number) => void;
  label: string;
  className?: string;
}) {
  if (!model?.files) return instead;
  return (
    <IfBroken key={model.files.garmentUrl} instead={instead}>
      <Suspense fallback={instead}>
        <WornModel files={model.files} className={className} {...view} />
        {/* 손님의 몸이 아니므로 누구에게 입혔는지 적는다. */}
        <p className="mt-1 text-center text-sm text-stone-600"><Rotate3d aria-hidden size={16} className="mr-1 inline align-[-3px]" />비슷한 체형(키 {model.presetBody.heightCm}cm)에 입힌 모습</p>
      </Suspense>
    </IfBroken>
  );
}
