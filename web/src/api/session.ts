import { useLife } from "@/features/shell/life-store";
import { useShop } from "@/features/shell/shop-store";
import type { Me } from "./contract";

/* 로그인은 서버의 쿠키가 정한다. 화면은 이름과 체형을 브라우저에 적어 두고 쓰므로, 서버의 답이 올 때마다 여기서 맞춘다. */

export function enter({ id, name }: Me) {
  useShop.setState(({ accountId, member }) => ({ accountId: id, account: name, member: accountId === id && member ? { ...member, name } : null }));
}

/** 다음 사람이 앞사람의 체형, 취향, 주소를 보지 않게 비운다. */
export function leave(returnTo: string | null = null) {
  useShop.getState().reset();
  useShop.getState().set({ returnTo });
  useLife.getState().put({ taste: null });
  useLife.getState().mark("address");
}
