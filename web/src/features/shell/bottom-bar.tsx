"use client";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/** 휴대폰에서 엄지가 닿는 아래쪽에 붙는 줄. 높이는 --bar 하나로 맞춘다. */
export const BottomBar = ({ children }: { children: ReactNode }) =>
  createPortal(<div className="[view-transition-name:bottom-bar] fixed inset-x-0 bottom-0 z-20 border-t border-stone-300 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"><div className="wrap flex h-17 items-center gap-2">{children}</div></div>, document.body);
