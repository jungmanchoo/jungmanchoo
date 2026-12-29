import { createHash } from "node:crypto";
import type { NewMemory } from "./contract.js";
import type { Conditions } from "./garment.js";
import type { Message } from "./llm.js";
import type { Vague } from "./search/narrow.js";
import type { Shopper } from "./shopper.js";

/** 같은 대화에 새 말이 와서 멈춘 답 */
export class Replaced extends Error {}

export type Conversation = {
  /** 한 번 묻고 답한 것이 한 묶음. 도구를 부른 기록까지 있어야 AI가 이어지는 말을 알아듣는다. */
  turns: Message[][];
  /** 마지막으로 보여 준 옷. "그중에"가 가리키는 것 */
  shownIds: string[];
  /** 이 대화에서 보여 준 목록 모두. "맨 처음 보여 준 코트"를 다시 물을 때 쓴다. 최근 것이 뒤에 온다. */
  shownLists?: string[][];
  /** 마지막 검색 하나가 보여 준 옷. "비교해 줘"가 견주는 것 */
  lastShown?: string[];
  /** lastShown을 남이 입을 옷으로 찾았음. 몇 마디 뒤에 견줘도 손님의 치수를 쓰지 않는다. */
  isLastForOther?: boolean;
  /** AI에게 알려 준, 장바구니에 담은 옷. 다음 말에서도 번호로 가리킬 수 있다. */
  cartIds?: string[];
  /** 도구가 알려 준 사실. AI의 말이 여기에 없는 치수나 가격을 담고 있으면 내보내지 않는다. */
  known: string[];
  /** 이번 대화에서 들은 취향. 나중에 한 말이 앞에 온다. 손님이 "기억해 줘"를 누르지 않아도 이 대화에서는 지킨다. */
  heard?: NewMemory[];
  /** 바로 앞 답이 옷 찾기 한 번이었으면 그때 실제로 쓴 조건. "흰색은?"처럼 하나만 바꾸는 말이 이어받는다. 대상(target)은 손님이 말한 것만 담는다. */
  lastSearch?: { conditions: Conditions; rest: string; byRules: true | "near"; /** 맞는 옷이 없어 손님이 말한 조건 하나를 빼고 찾았다. */ loosened?: true };
  /** 바로 앞 말이 종류, 색, 값 없이 막연했으면 그때 찾은 조건. 좁히는 단추가 이어받는다. */
  vague?: Vague;
};
type Kept = { conversation: Conversation; usedAt: number; arrival: number; running: AbortController | null };

const MAX_KEPT = 1_000;
const IDLE_MS = 2 * 60 * 60 * 1_000;
const MAX_TURNS = 20;
const MAX_KNOWN = 200;
/** 대화 하나에서 기억하는, 보여 준 목록의 수 */
export const MAX_LISTS = 20;

/** 쇼핑몰 서버가 답하지 않아 누구인지 모를 때는 쿠키로 가른다. 쿠키를 그대로 두지 않으려고 해시를 쓴다. */
export const ownerOf = (shopper: Shopper, cookie = "") =>
  shopper.kind === "member" ? `member:${shopper.id}` : shopper.kind === "guest" ? "guest" : `unknown:${createHash("sha256").update(cookie).digest("hex")}`;

/** shortcut: 대화를 이 서버의 메모리에만 둔다. 서버를 껐다 켜면 잊는다. 서버를 두 대로 늘릴 때 Redis로 옮긴다. */
export class Conversations {
  private readonly kept = new Map<string, Kept>();
  private arrivals = 0;

  /** 손님을 확인하는 동안 순서가 뒤바뀔 수 있어서, 요청이 온 순서를 먼저 적어 둔다. */
  arrive = () => ++this.arrivals;

  /** 같은 대화에서 아직 답하는 중이면 그 답을 멈추고 새 답을 시작한다. 손님마다 따로 두어 남의 대화는 이어 볼 수 없다. */
  begin(owner: string, conversationId: string, arrival: number): { conversation: Conversation; signal: AbortSignal; end: (turn: Message[] | null) => void } {
    const key = JSON.stringify([owner, conversationId]);
    const kept: Kept = this.kept.get(key) ?? { conversation: { turns: [], shownIds: [], known: [] }, usedAt: 0, arrival: 0, running: null };
    const running = new AbortController();
    if (arrival < kept.arrival) {
      running.abort(new Replaced());
      return { conversation: kept.conversation, signal: running.signal, end: () => {} };
    }
    kept.running?.abort(new Replaced());
    Object.assign(kept, { running, arrival, usedAt: Date.now() });
    // 다시 넣어야 방금 쓴 대화가 맨 뒤로 가서, 오래 안 쓴 것부터 지울 수 있다.
    this.kept.delete(key);
    this.kept.set(key, kept);
    this.forgetOld();
    return {
      conversation: kept.conversation,
      signal: running.signal,
      end: (turn) => {
        if (kept.running !== running) return;
        kept.running = null;
        const { conversation } = kept;
        if (turn) conversation.turns = [...conversation.turns, turn].slice(-MAX_TURNS);
        conversation.known = conversation.known.slice(-MAX_KNOWN);
      },
    };
  }

  private forgetOld() {
    for (const [key, { usedAt, running }] of this.kept) {
      if (this.kept.size <= MAX_KEPT && Date.now() - usedAt <= IDLE_MS) break;
      // 답하는 중인 대화는 지우지 않는다. 누가 대화를 많이 열어도 다른 손님의 답이 끊기지 않는다.
      if (!running) this.kept.delete(key);
    }
  }
}
