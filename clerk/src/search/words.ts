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
  { type: "바람막이", kind: "outer", words: ["바람막이", "윈드브레이커"] },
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
  green: ["초록색", "초록", "녹색", "그린", "연두"],
  purple: ["보라색", "보라", "퍼플", "라벤더"],
  navy: ["남색", "네이비", "곤색", "진청"],
};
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

/** "길다는", "작단"처럼 후기에 적힌 말을 옮기는 꼴과, "길이", "기장은"처럼 이름으로 묻는 꼴 */
const asks = (stems: string, names: string) => new RegExp(`^(?:${[stems && `(?:${stems})(?:다는|단|다던|다고)`, names && `(?:${names})(?:은|는|이|가|도|에)?`].filter(Boolean).join("|")})$`);
/** 후기에서 찾는 이야기. asked는 손님이 묻는 낱말 하나, written은 후기에 적힌 말이다. "길다는 말"을 물으면 "길어서 줄였어요"를 찾아야 해서 둘이 다르다. */
export const reviewTopics: { about: string; asked: RegExp; written: RegExp }[] = [
  { about: "길이", asked: asks("길|짧", "길이|기장|총장"), written: /길[어고이은다었면]|긴 |짧|기장|총장/ },
  { about: "크기", asked: asks("크|작", "사이즈|크기|핏"), written: /사이즈|크[게고다네]|커[요서]|컸|큰 |작[게고다네아은]|끼[어지고]|낀|핏|딱 ?맞|넉넉|헐렁/ },
  { about: "두께", asked: asks("두껍|얇|도톰하", "두께"), written: /두께|두껍|두꺼|얇|도톰/ },
  { about: "보온", asked: asks("따뜻하|따듯하|춥|덥", "보온|보온성"), written: /따뜻|따듯|보온|춥|추[워운웠]|덥|더[워운웠]|겨울/ },
  { about: "비침", asked: asks("비친", "비침"), written: /비[치쳐침친칠쳤]/ },
  { about: "신축성", asked: asks("늘어난", "신축성|스판"), written: /신축|스판|늘어/ },
  { about: "세탁", asked: asks("줄어든", "세탁|빨래"), written: /세탁|빨[아래면았]|드라이|건조기|줄[지어었]/ },
  { about: "촉감", asked: asks("까끌거린|까끌하|까끌까끌하|따갑|부드럽", "촉감"), written: /까끌|따가|따갑|부드|뻣뻣|촉감/ },
  { about: "무게", asked: asks("무겁|가볍", "무게"), written: /무게|무겁|무거|가볍|가벼/ },
  { about: "보풀", asked: asks("", "보풀"), written: /보풀/ },
  { about: "구김", asked: asks("구겨진", "구김|주름"), written: /구김|구겨|주름/ },
  { about: "냄새", asked: asks("", "냄새"), written: /냄새/ },
  { about: "허리", asked: asks("", "허리"), written: /허리/ },
  { about: "어깨", asked: asks("", "어깨"), written: /어깨/ },
];
