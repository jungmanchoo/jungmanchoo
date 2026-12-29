import { endConversation } from "@/features/clerk/agent-client";
import { useClerk } from "@/features/clerk/clerk-store";
import { useWork } from "@/features/seller/work-store";
import { useLife } from "@/features/shell/life-store";
import { type Member, useShop } from "@/features/shell/shop-store";
import type { BodyProfile, Me } from "./contract";
import { SERVER } from "./server";

/* 로그인은 서버의 쿠키가 정한다. 화면은 이름과 체형을 브라우저에 적어 두고 쓰므로, 서버의 답이 올 때마다 여기서 맞춘다. */

export const memberOf = (name: string, { info, body, preference, measuredParts, photoParts }: BodyProfile): Member => ({ name, info, body, preference, measuredParts, photoParts });

export function enter({ id, name, personalized, bodyProfile }: Me) {
  // 로그아웃하지 않고 다른 계정으로 들어왔으면 앞사람의 것을 먼저 비운다. 로그인 전에 고른 것은 계정이 없으니 그대로 둔다.
  const { accountId, returnTo } = useShop.getState();
  if (accountId && accountId !== id) leave(returnTo);
  useShop.setState({ accountId: id, account: name, personalized, member: bodyProfile && memberOf(name, bodyProfile) });
}

/** 다음 사람이 앞사람의 체형, 주소, 수선 내역, 룩로그 글, 껄룩이와 나눈 말을 보지 않게 비운다. */
export function leave(returnTo: string | null = null) {
  useShop.getState().reset();
  useShop.getState().set({ returnTo });
  useLife.getState().reset();
  // 질문은 판매자도 보는 값이라 지우지 않고, 내 것이라는 표시만 뺀다.
  // 서버에 올리려던 옷은 앞사람의 것이라 비운다. 예시 주문을 위에서 지웠으니 예시 가게도 닫아, 다음에 함께 다시 열리게 한다.
  useWork.setState(({ questions, editing, shop }) => ({ editing: SERVER ? null : editing, shop: SERVER ? null : shop, questions: questions.map((question) => ({ ...question, isMine: false })) }));
  useClerk.setState({ lines: [], sizes: null, request: "" });
  endConversation();
}
