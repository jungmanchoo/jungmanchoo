import type { Color, Kind, Target } from "../garment.js";

/** 손님이 쓰는 말과 상품 종류를 잇는 표. 긴 말이 먼저 걸리게 찾는다. */
export const typeWords: { type: string; kind: Kind; words: string[] }[] = [
  { type: "슬랙스", kind: "pants", words: ["슬랙스", "정장바지", "정장 바지", "양복바지"] },
  { type: "청바지", kind: "pants", words: ["청바지", "데님팬츠", "데님 팬츠", "진바지"] },
  { type: "면바지", kind: "pants", words: ["면바지", "치노팬츠", "치노 팬츠", "코튼팬츠", "코튼 팬츠"] },
  { type: "조거팬츠", kind: "pants", words: ["조거팬츠", "조거 팬츠", "조거", "츄리닝", "추리닝", "트레이닝바지", "트레이닝 바지", "트레이닝 팬츠"] },
  { type: "반바지", kind: "pants", words: ["반바지", "쇼츠", "숏팬츠"] },
  { type: "카고팬츠", kind: "pants", words: ["카고팬츠", "카고 팬츠", "카고바지", "카고"] },
  { type: "레깅스", kind: "pants", words: ["레깅스"] },
  { type: "플리츠스커트", kind: "skirt", words: ["플리츠스커트", "플리츠 스커트", "주름치마", "주름 치마"] },
  { type: "미니스커트", kind: "skirt", words: ["미니스커트", "미니 스커트", "짧은 치마"] },
  { type: "롱스커트", kind: "skirt", words: ["롱스커트", "롱 스커트", "긴 치마", "롱치마"] },
  { type: "니트", kind: "top", words: ["니트", "스웨터", "풀오버"] },
  { type: "셔츠", kind: "top", words: ["셔츠", "남방", "와이셔츠"] },
  { type: "블라우스", kind: "top", words: ["블라우스"] },
  { type: "맨투맨", kind: "top", words: ["맨투맨", "스웨트셔츠", "스웨트 셔츠"] },
  { type: "후드티", kind: "top", words: ["후드티", "후디", "후드 티"] },
  { type: "반팔티", kind: "top", words: ["반팔 티셔츠", "반팔티", "반팔", "반소매", "티셔츠"] },
  { type: "긴팔티", kind: "top", words: ["긴팔 티셔츠", "긴팔티", "긴팔", "롱슬리브", "티셔츠"] },
  { type: "후드집업", kind: "top", words: ["후드집업", "후드 집업", "집업 후드"] },
  { type: "코트", kind: "outer", words: ["코트"] },
  { type: "패딩", kind: "outer", words: ["패딩", "다운재킷", "다운 재킷", "점퍼"] },
  { type: "무스탕", kind: "outer", words: ["무스탕"] },
  { type: "블레이저", kind: "outer", words: ["블레이저", "정장 재킷", "정장 자켓", "마이"] },
  { type: "가디건", kind: "outer", words: ["가디건", "카디건"] },
  { type: "바람막이", kind: "outer", words: ["바람막이", "윈드브레이커", "바막"] },
  { type: "원피스", kind: "dress", words: ["원피스", "드레스"] },
];
export const kindWords: { kind: Kind; words: string[] }[] = [
  { kind: "pants", words: ["바지", "팬츠", "하의"] },
  { kind: "skirt", words: ["치마", "스커트"] },
  { kind: "outer", words: ["겉옷", "아우터", "외투", "재킷", "자켓", "잠바"] },
  { kind: "top", words: ["상의", "윗옷", "윗도리"] },
];
/** 긴 말부터 봐야 "청바지"에서 "바지"만 읽지 않는다. */
export const longestFirst = (words: string[]) => [...new Set(words)].sort((a, b) => b.length - a.length);
export const garmentWords = longestFirst([...typeWords, ...kindWords].flatMap(({ words }) => words));
export const colorWords: Record<Color, string[]> = {
  black: ["검은색", "검정색", "검정", "검은", "까만", "블랙"],
  gray: ["회색", "그레이", "차콜", "먹색"],
  white: ["흰색", "하얀색", "하얀", "흰", "화이트", "아이보리", "크림색", "크림"],
  beige: ["베이지", "모래색"],
  brown: ["갈색", "브라운", "카멜", "밤색"],
  red: ["빨간색", "빨간", "빨강", "레드", "와인색", "와인", "버건디"],
  pink: ["분홍색", "분홍", "핑크"],
  khaki: ["카키", "올리브", "국방색"],
  blue: ["파란색", "파란", "파랑", "하늘색", "블루", "중청", "연청"],
  yellow: ["노란색", "노란", "노랑", "옐로우", "머스타드"],
  green: ["초록색", "초록", "청록", "녹색", "그린", "연두"],
  purple: ["보라색", "보라", "퍼플", "라벤더"],
  navy: ["남색", "네이비", "곤색", "진청"],
};
/**
 * 뜻이 같은 말. 상품 이름에는 한국어와 영어가 섞여 있어서, 손님이 쓰는 말이 이름에 그대로 적혀 있지 않을 때가 많다.
 * 색은 조건으로 거르므로 넣지 않는다. 옷 종류(typeWords)는 다른 종류의 이름에도 쓰이는 것("패딩 팬츠")만 넣는다. 한 말이 다른 뜻으로도 쓰이면 넣지 않는다.
 */
export const sameWords: string[][] = [
  // 소재
  ["플리스", "후리스", "후리쓰", "fleece"], ["코듀로이", "골덴", "고르덴", "corduroy"], ["울", "모직", "wool"], ["가죽", "레더", "leather"], ["스웨이드", "세무", "suede"],
  ["린넨", "리넨", "linen"], ["데님", "denim"], ["실크", "silk"], ["캐시미어", "cashmere"], ["벨벳", "벨로아", "velvet", "velour"], ["와플", "waffle"], ["메쉬", "망사", "mesh"],
  ["보아", "뽀글이", "덤블", "쉐르파", "sherpa", "boa"], ["시어링", "양털", "shearling"], ["방수", "고어텍스", "waterproof", "gore tex"],
  // 무늬
  ["스트라이프", "줄무늬", "단가라", "stripe"], ["체크", "check", "gingham", "plaid"], ["도트", "땡땡이", "물방울", "dot"], ["꽃무늬", "플라워", "플로럴", "floral", "flower"],
  ["호피", "레오파드", "leopard"], ["페어아일", "노르딕", "fair isle", "nordic"], ["꽈배기", "케이블", "cable"],
  // 목, 소매, 여밈
  ["하이넥", "터틀넥", "목폴라", "폴라티", "폴라", "모크넥", "turtle neck", "turtleneck", "high neck", "mock neck"], ["헨리넥", "henley"], ["브이넥", "v neck"], ["라운드넥", "크루넥", "crew neck"],
  ["민소매", "소매없는", "나시", "슬리브리스", "sleeveless"], ["래글런", "나그랑", "raglan"], ["하프집업", "반집업", "half zip"], ["집업", "지퍼", "zip up", "zip"],
  // 모양
  ["부츠컷", "나팔", "나팔바지", "플레어", "bootcut", "flare"], ["스트레이트", "일자", "일자로", "straight"], ["와이드", "wide"], ["크롭", "숏", "짧은", "crop", "short"], ["롱", "긴 기장", "long"], ["오버핏", "오버사이즈", "oversize"],
  ["하늘색", "스카이", "sky"], ["플리츠", "pleat"], ["프릴", "러플", "frill", "ruffle"], ["퀼팅", "누빔", "quilt"], ["워싱", "워시드", "wash"], ["자수", "embroider"],
  // 옷 이름
  ["더플", "떡볶이", "duffle"], ["보머", "항공점퍼", "항공잠바", "항공", "bomber", "ma 1"], ["야상", "필드자켓", "필드재킷", "field jacket", "m65"], ["아노락", "anorak"], ["트레이닝", "추리닝", "츄리닝", "조거", "sweatpants"], ["패딩", "padded", "puffer"],
];
export const targetWords: Record<Target, string[]> = {
  남성: ["남자", "남성", "남친", "남편", "아빠", "아버지", "할아버지", "오빠", "남동생"],
  여성: ["여자", "여성", "여친", "아내", "엄마", "어머니", "할머니", "누나", "언니", "여동생"],
  키즈: ["아이", "키즈", "아기", "유아", "아들", "조카"],
  유니섹스: [],
};

/** 상품명에서 종류를 읽는 규칙. 위에서부터 먼저 맞는 것을 쓴다. "덕다운 점퍼"가 "점퍼"보다 앞에 있어야 한다. */
export const typeRules: [RegExp, string, Kind][] = [
  [/dress(?! shirt)|원피스/i, "원피스", "dress"], [/스커트|skirt/i, "스커트", "skirt"],
  [/버튼 ?다운|button[- ]?down|dress shirt|드레스 ?셔츠/i, "셔츠", "top"],
  [/레깅스/, "레깅스", "pants"], [/쇼츠|하프팬츠/, "반바지", "pants"], [/카고|cargo/i, "카고팬츠", "pants"], [/슬랙스|slacks/i, "슬랙스", "pants"],
  [/데님 (카펜터 |팬츠)|데님 팬츠|플리티드 진|denim pants|데님$/i, "청바지", "pants"], [/치노|chino/i, "면바지", "pants"],
  [/트레이닝팬츠|sweatpants|(플리스|fleece) (팬츠|pants)/i, "조거팬츠", "pants"], [/팬츠|pants/i, "바지", "pants"],
  [/다운|down|패딩|padded|퍼프 자켓|인슐레이션|N2B|parka/i, "패딩", "outer"], [/코트|coat/i, "코트", "outer"], [/무스탕|shearling|시어링/i, "무스탕", "outer"],
  [/고어텍스|윈드브레이커/, "바람막이", "outer"], [/아우터형 셔츠/, "재킷", "outer"],
  [/cardigan|가디건/i, "가디건", "outer"], [/(후드 ?집업|hoody zip up)/i, "후드집업", "top"], [/후디|hoody/i, "후드티", "top"],
  [/니트|knit|sweater/i, "니트", "top"], [/맨투맨|스웻 ?셔츠|스웨트 ?셔츠|sweat ?shirt/i, "맨투맨", "top"], [/반팔/, "반팔티", "top"],
  [/티셔츠|롱슬리브|t-?shirt/i, "긴팔티", "top"], [/셔츠|shirt/i, "셔츠", "top"], [/anorak/i, "맨투맨", "top"],
  [/자켓|재킷|점퍼|jacket|jumper|MA-1|풀집업/i, "재킷", "outer"],
];

/**
 * 후기에서 찾는 이야기 하나. "길다는 말"을 물으면 "길어서 줄였어요"를 찾아야 해서, 손님이 묻는 꼴과 후기에 적힌 꼴을 따로 적는다.
 * asked는 손님이 묻는 낱말 하나("길다는", "작단", "기장은"), written은 후기에 적힌 말이다. sides는 "길다"와 "짧다"처럼 맞서는 말이라, 물은 쪽을 먼저 보여 준다.
 */
const reviewTopic = (about: string, names: string, written: string, ...sides: [stem: string, written: string][]) => {
  const quoting = (stem: string) => `(?:${stem})(?:다는|단|다던|다고)`;
  return {
    about,
    asked: new RegExp(`^(?:${[`(?:${names})(?:은|는|이|가|도|에)?`, ...sides.map(([stem]) => quoting(stem))].join("|")})$`),
    written: new RegExp([written, ...sides.map(([, words]) => words)].join("|")),
    sides: sides.map(([stem, words]) => ({ asked: new RegExp(quoting(stem)), written: new RegExp(words) })),
  };
};
/** 낱말의 첫머리에 있을 때만 맞는 말. "길게", "길더라고요"처럼 뒤는 여러 꼴로 이어지고, "생긴"의 "긴"과 "시작"의 "작"은 뺀다. */
const starting = (stems: string) => `(?<![가-힣])(?:${stems})`;
export const reviewTopics = [
  reviewTopic("길이", "길이|기장|총장", "기장|총장", ["길", `길[어이었]|${starting("길(?!거리)|긴")}`], ["짧", "짧"]),
  reviewTopic("크기", "사이즈|크기|핏", "사이즈|핏|딱 ?맞", ["크", `커[요서]|컸|넉넉|헐렁|${starting("크(?!림|롭|로)|큰|커(?!피|버|튼|플|프)")}`], ["작", `작[아았]|끼[어지고]|낀|${starting("작(?!년|업|품)")}`]),
  reviewTopic("두께", "두께", "두께", ["두껍|도톰하", "두껍|두꺼|도톰"], ["얇", "얇"]),
  reviewTopic("보온", "보온|보온성", "보온|겨울", ["따뜻하|따듯하", "따뜻|따듯"], ["춥", "춥|추[워운울웠]"], ["덥", "덥|더[워운울웠]"]),
  reviewTopic("비침", "비침", "비[치쳐침칠쳤]", ["비친", "비친"]),
  reviewTopic("신축성", "신축성|스판", "신축|스판", ["늘어난", "늘[어었더]"]),
  reviewTopic("세탁", "세탁|빨래", "세탁|빨[아래면았고]|드라이|건조기", ["줄어든", "줄[지어었더]"]),
  reviewTopic("촉감", "촉감", "촉감", ["까끌거린|까끌하|까끌까끌하|따갑", "까끌|따가|따갑|뻣뻣"], ["부드럽", "부드"]),
  reviewTopic("무게", "무게", "무게", ["무겁", "무겁|무거"], ["가볍", "가볍|가벼"]),
  reviewTopic("보풀", "보풀", "보풀"),
  reviewTopic("구김", "구김|주름", "구김|주름", ["구겨진", "구겨"]),
  reviewTopic("냄새", "냄새", "냄새"),
  reviewTopic("허리", "허리", "허리"),
  reviewTopic("어깨", "어깨", "어깨"),
];
