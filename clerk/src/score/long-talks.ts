/*
 * 토큰을 셀 때 쓰는 긴 대화. (pnpm score tokens)
 * replies는 AI가 했다고 치는 답이고, 글이면 말, 배열이면 도구 부름이다.
 * 말의 비율은 짐작이다. 로그에는 손님의 말을 남기지 않아 실제 비율을 알 수 없다.
 */
type Call = [name: string, args: Record<string, unknown>];
/** onShown은 바로 앞에 보여 준 옷 가운데 몇 번째의 상품 화면으로 옮기는지. 적지 않으면 있던 화면에 그대로 있다. */
export type LongTalk = { name: string; turns: { text: string; onShown?: number; replies: (string | Call[])[] }[] };

const find = (args: Record<string, unknown>): Call[] => [["find_clothes", args]];
const read = (field: string, about: string): Call[] => [["read_product", { field, about }]];

const narrowing: LongTalk["turns"] = [
  { text: "출근할 때 입을 단정한 바지 좀 골라 줄래요?", replies: [find({ kinds: ["pants"], rest: "단정하고 격식 있는" })] },
  { text: "음 너무 딱딱해 보이는데 좀 편한 느낌으로요", replies: [find({ kinds: ["pants"], rest: "편하면서 단정한" })] },
  { text: "아까보다 밝은 색이면 좋겠어요", replies: [find({ kinds: ["pants"], colors: ["beige", "gray"], rest: "편하면서 단정한" })] },
  { text: "거기에 같이 입을 만한 윗옷도 궁금해요", replies: [find({ kinds: ["top"], rest: "단정한 셔츠나 니트" })] },
  { text: "방금 본 것들 말고 조금 더 포근한 걸로 부탁해요", replies: [find({ kinds: ["top"], rest: "포근한" })] },
];
const reading: LongTalk["turns"] = [
  { text: "주말에 편하게 걸칠 만한 겉옷 있을까요?", replies: [find({ kinds: ["outer"], rest: "편하게 걸치는" })] },
  { text: "사이즈가 하나씩 커질 때마다 길이랑 품이 어떻게 달라지는지 알려 줄 수 있어요?", onShown: 0, replies: [read("sizeChart", "길이와 품"), "사이즈가 커질수록 조금씩 길고 넉넉해져요."] },
  { text: "그럼 이런 분위기에 받쳐 입을 윗옷도 골라 주세요", replies: [find({ kinds: ["top"], rest: "편한 느낌" })] },
  { text: "그중에서 제일 얌전해 보이는 건 뭐 같아요?", replies: [find({ kinds: ["top"], among: "previous", rest: "얌전하고 단정한" })] },
  { text: "그럼 바지까지 맞춰서 한 벌로 생각해 보고 싶어요", replies: [find({ kinds: ["pants"], rest: "편하고 단정한" })] },
];

export const longTalks: LongTalk[] = [
  { name: "좁히기 5번", turns: narrowing },
  { name: "읽기 5번", turns: reading },
  { name: "좁히기와 읽기 10번", turns: [...narrowing, ...reading] },
  { name: "읽기와 좁히기 10번", turns: [...reading, ...narrowing] },
];
