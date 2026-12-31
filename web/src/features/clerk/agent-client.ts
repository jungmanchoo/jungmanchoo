import type { ClerkEvent, ClerkRequest } from "./agent-contract";
import { shows } from "@/features/shell/unready";
import { practiceAgent } from "./practice-agent";

/** 껄룩이 서버의 주소. 쇼핑몰 서버(NEXT_PUBLIC_API_URL)와 따로 켜고 끈다. 비어 있으면 연습 규칙이 답한다. */
const SERVER = process.env.NEXT_PUBLIC_CLERK_URL ?? "";
/** 연습 규칙은 사진을 보지 못한다. */
export const seesPhotos = SERVER !== "";
/** 이만큼 아무 소식이 없으면 서버가 멈춘 것으로 본다. */
const SILENCE_MS = 20_000;

let id = "";
export const conversationId = () => (id ||= crypto.randomUUID());
/** 다음 말부터 새 대화로 시작한다. */
export const endConversation = () => { id = ""; };

/** 껄룩이의 답을 하나씩 받는다. 답이 끝나면 그냥 끝나고, 끊기거나 서버가 못 한다고 하면 오류를 던진다. signal을 멈추면 연결도 바로 끊는다. */
export const askAgent = (request: ClerkRequest, signal: AbortSignal): AsyncGenerator<ClerkEvent> => withoutAskSeller(SERVER ? askServer(request, signal) : practiceAgent(request));

/** 판매자에게 묻기를 숨긴 동안, 껄룩이가 물어봐 주겠다는 말과 단추를 뺀다. 모른다는 말만 남는다. */
async function* withoutAskSeller(events: AsyncGenerator<ClerkEvent>): AsyncGenerator<ClerkEvent> {
  for await (const event of events) {
    if (shows.askSeller) yield event;
    else if (event.type === "say") yield { ...event, text: event.text.replace(/\s*[^.?!]*판매자(님)?(에게|께|한테)[^.?!]*(묻|물|여쭤|여쭐|여쭈|문의|질문|확인|전해|전달)[^.?!]*[.?!]?/g, "") || "상품 정보에 적혀 있지 않아요." };
    else if (event.type === "offer") {
      const offers = event.offers.filter(({ kind }) => kind !== "askSeller");
      if (offers.length > 0) yield { ...event, offers };
    } else yield event;
  }
}

function readEvent(block: string): ClerkEvent | null {
  const data = block.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
  return data ? (JSON.parse(data) as ClerkEvent) : null;
}

async function* askServer(request: ClerkRequest, signal: AbortSignal): AsyncGenerator<ClerkEvent> {
  const stop = new AbortController();
  const leave = () => stop.abort();
  signal.addEventListener("abort", leave);
  let timer = setTimeout(leave, SILENCE_MS);
  try {
    const response = await fetch(`${SERVER}/clerk/messages`, {
      method: "POST", credentials: "include", signal: stop.signal, headers: { "Content-Type": "application/json", Accept: "text/event-stream" }, body: JSON.stringify(request),
    });
    if (!response.ok || !response.body) throw new Error(`껄룩이 서버가 ${response.status}로 답했다`);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { done, value = "" } = await reader.read();
      clearTimeout(timer);
      timer = setTimeout(leave, SILENCE_MS);
      const blocks = (rest + value).replaceAll("\r\n", "\n").split("\n\n");
      rest = done ? "" : blocks.pop()!;
      for (const block of blocks) {
        const event = readEvent(block);
        if (event?.type === "done") return;
        if (event?.type === "error") throw new Error(`${event.code}: ${event.message}`);
        if (event) yield event;
      }
      if (done) throw new Error("껄룩이 서버가 답을 끝내지 않고 연결을 닫았다");
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", leave);
    stop.abort();
  }
}
