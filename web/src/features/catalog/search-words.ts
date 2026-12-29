/** 상품 검색에서 뜻이 같은 말. 쇼핑몰 서버(api/src/products)와 연습 서버(web/src/features/catalog)가 똑같은 파일을 쓴다. */
type Kind = "top" | "outer" | "pants" | "skirt" | "dress";
/** words 가운데 하나를 적으면 find에 맞는 옷도 찾는다. kind가 있으면 그 종류의 옷만 더한다. */
type Same = { words: string[]; find: string; kind?: Kind };

/** 영어는 낱말 전체만 본다. red가 tailored에 걸리지 않게 한다. */
const en = (words: string) => `(?<![a-z0-9])(?:${words})(?![a-z0-9])`;
/** 다른 낱말 속에 든 것은 아닌 한글 낱말. "스레드"의 "레드", "해보라"의 "보라"를 뺀다. */
const alone = (words: string) => `(?<![가-힣])(?:${words})(?![가-힣])`;
const same = (words: string, find: string, kind?: Kind): Same => ({ words: words.split(","), find, kind });

// 정규식은 SQL(PostgreSQL)과 JavaScript에서 뜻이 같은 문법만 쓴다. 손님이 적은 글자는 lettersOf로만 넣는다.
export const searchGroups: Same[] = [
  // 색은 같은 색을 부르는 이름만 묶는다. 회색으로 차콜을, 흰색으로 아이보리를 찾지 않는다.
  same("검정,검정색,검은,검은색,까만,까만색,블랙,black", `검정|검은|까만|블랙|${en("black")}`),
  same("흰,흰색,하얀,하얀색,화이트,white", `흰|하얀|화이트|${en("white")}`),
  same("아이보리,ivory", `아이보리|${en("ivory")}`),
  same("크림,크림색,cream", `(?<!아이스|스)크림|${en("cream")}`),
  same("회색,그레이,gray,grey", `회색|그레이(?!프)|${en("gr[ae]y")}`),
  same("차콜,charcoal", `차콜|${en("charcoal")}`),
  same("베이지,모래색,beige", `베이지|모래색|${en("beige")}`),
  same("갈색,브라운,밤색,brown", `갈색|브라운|밤색|${en("brown")}`),
  same("카멜,camel", `카멜|${en("camel")}`),
  same("빨강,빨간,빨간색,레드,red", `빨강|빨간|(?:다크|딥) ?레드|${alone("레드")}|레드(?=색)|${en("red")}`),
  same("와인,와인색,wine", `와인(?!딩)|${en("wine")}`),
  same("버건디,burgundy", `버건디|${en("burgundy")}`),
  same("분홍,분홍색,핑크,pink", `분홍|핑크|${en("pink")}`),
  same("카키,국방색,khaki", `카키|국방색|${en("khaki")}`),
  same("올리브,olive", `올리브|${en("olive")}`),
  same("파랑,파란,파란색,블루,blue", `파랑|파란|블루(?!종|투)|${en("blue")}`),
  same("하늘색,스카이블루", `하늘색|스카이 ?블루|${en("sky ?blue")}`),
  same("노랑,노란,노란색,옐로우,yellow", `노랑|노란|옐로우|${en("yellow")}`),
  same("머스타드,머스터드,mustard", `머스타드|머스터드|${en("mustard")}`),
  same("초록,초록색,녹색,그린,green", `초록|녹색|${alone("그린")}|${en("green")}`),
  same("보라,보라색,퍼플,purple", `보라색|연보라|${alone("보라")}|퍼플|${en("purple")}`),
  same("라벤더,lavender", `라벤더|${en("lavender")}`),
  same("남색,네이비,곤색,navy", `남색|네이비|곤색|${en("navy")}`),

  // 표기만 다른 말은 종류를 가리지 않아서, 어느 표기로 찾아도 결과가 같다.
  same("재킷,자켓,jacket,jackets", `재킷|자켓|${en("jackets?")}`),
  same("가디건,카디건,cardigan", `가디건|카디건|${en("cardigans?")}`),

  same("코트,coat,coats", `코트|${en("(?:rain|trench)?coats?")}`, "outer"),
  same("점퍼,잠바,jumper", `점퍼|잠바|${en("jumpers?")}`, "outer"),
  // "버튼다운"의 다운은 솜털이 아니다.
  same("패딩,다운,padding,padded,down", `패딩|(?:덕|구스) ?다운|(?<!버튼 ?)(?:${alone("다운")}|다운 ?(?:재킷|자켓|점퍼))|(?<!button[- ]?)${en("down")}|${en("padded|padding|puffer")}`, "outer"),
  same("블레이저,blazer", `블레이저|${en("blazers?")}`, "outer"),
  same("바람막이,윈드브레이커,windbreaker", `바람막이|윈드브레이커|${en("windbreakers?")}`, "outer"),
  same("무스탕,시어링,shearling", `무스탕|시어링|${en("shearling|mustang")}`, "outer"),
  same("아우터,겉옷,외투,outer", `아우터|겉옷`, "outer"),

  // "진"은 다른 낱말에 너무 많이 들어 있어서 넣지 않는다.
  same("청바지,진바지,jean,jeans", `청바지|진바지|데님|플리티드 진|${en("denim|jeans?")}`, "pants"),
  same("데님,denim", `데님|${en("denim")}`),
  same("슬랙스,정장바지,양복바지,slacks", `슬랙스|정장 ?바지|양복 ?바지|${en("slacks")}`, "pants"),
  same("면바지,치노,치노팬츠,코튼팬츠,chino,chinos", `면바지|치노|코튼 ?팬츠|${en("chinos?")}`, "pants"),
  same("조거,조거팬츠,트레이닝바지,츄리닝,추리닝,sweatpants,jogger,joggers", `조거|트레이닝 ?(?:바지|팬츠)|츄리닝|추리닝|${en("joggers?|sweat ?pants")}`, "pants"),
  same("반바지,쇼츠,숏팬츠,shorts", `반바지|쇼츠|(?:숏|하프) ?팬츠|${en("shorts")}`, "pants"),
  same("카고,카고팬츠,카고바지,cargo", `(?<!시)카고|${en("cargo")}`, "pants"),
  same("레깅스,leggings", `레깅스|${en("leggings")}`, "pants"),
  same("바지,팬츠,하의,pants,trousers", `바지|팬츠|${en("pants|trousers")}`, "pants"),

  same("스커트,치마,skirt", `스커트|치마|${en("skirts?")}`, "skirt"),
  same("원피스,드레스,dress", `원피스|드레스(?! ?셔츠)|${en("dress(?:es)?(?! ?shirt)")}`, "dress"),

  same("니트,스웨터,knit,sweater", `니트|스웨터|${en("knit(?! ?hood)|knitwear|sweaters?")}`, "top"),
  same("셔츠,남방,와이셔츠,shirt,shirts", `남방|(?<!티|티 |스웨트|스웨트 |스웻|스웻 )셔츠|(?<!(?:^t|[^a-z0-9]t)[- ]|sweat )${en("shirts?")}`, "top"),
  same("블라우스,blouse", `블라우스|${en("blouses?")}`, "top"),
  // sweat만 넣으면 sweater가 걸린다.
  same("맨투맨,스웨트셔츠,스웻셔츠,sweatshirt,sweatshirts", `맨투맨|(?:스웨트|스웻) ?셔츠|${en("sweat ?shirts?")}`, "top"),
  same("후드티,후디,hoodie,hoody", `후드 ?티|후디|${en("hoodies?|hoody")}`, "top"),
  same("티셔츠,tshirt,t-shirt,tee", `티셔츠|${en("t[- ]?shirts?|tees?")}`, "top"),
  same("반팔,반팔티,반소매", `반팔|반소매|${en("short[- ]sleeve[sd]?")}`, "top"),
  same("긴팔,긴팔티,롱슬리브", `긴팔|롱 ?슬리브|${en("long[- ]sleeve[sd]?")}`, "top"),
];

export const synonymsOf = (word: string) => searchGroups.filter(({ words }) => words.includes(word.toLowerCase()));

/** "검정바지"처럼 붙여 쓴 말을 표에 있는 두 낱말로 나눈다. "청바지"처럼 표에 통째로 있거나, 한쪽이라도 표에 없으면 null */
export function splitWord(word: string): [string, string] | null {
  if (synonymsOf(word).length > 0) return null;
  for (let at = 1; at < word.length; at++) {
    const parts: [string, string] = [word.slice(0, at), word.slice(at)];
    if (parts.every((part) => synonymsOf(part).length > 0)) return parts;
  }
  return null;
}

/** about(소문자로 바꾼 옷의 글)에 그 낱말이나 뜻이 같은 말이 있는지. 서버는 같은 일을 SQL로 한다. */
export const hasWord = (about: string, kind: string, word: string): boolean =>
  about.includes(word.toLowerCase()) || synonymsOf(word).some((each) => (!each.kind || each.kind === kind) && new RegExp(each.find).test(about))
  || (splitWord(word)?.every((part) => hasWord(about, kind, part)) ?? false);

/** 손님이 적은 글자를 그대로 찾는 정규식. 찾을 글의 띄어쓰기는 가리지 않는다. */
const lettersOf = (text: string) => [...text.toLowerCase().replace(/\s+/g, "")].map((letter) => letter.replace(/[^\p{L}\p{N}]/u, "\\$&")).join("\\s*");

/** 붙여 쓴 "일자슬랙스"로 "일자 슬랙스"를 찾는 정규식. "코트 니트"가 "트니"에 걸리지 않게 낱말의 처음부터 견준다. */
export const joinedPattern = (text: string) => `(?:^|\\s)${lettersOf(text)}`;

const FIRST = 0xac00; // "가"
const FINALS = 28;
const VOWELS = 21;
const initials = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
/** 받침마다 남는 받침과, 다음 글자의 첫소리가 될 자음. "닭"은 "달ㄱ"이 될 수 있다. */
const finals = ["", "ㄱ", "ㄲ", "ㄱㅅ", "ㄴ", "ㄴㅈ", "ㄴㅎ", "ㄷ", "ㄹ", "ㄹㄱ", "ㄹㅁ", "ㄹㅂ", "ㄹㅅ", "ㄹㅌ", "ㄹㅍ", "ㄹㅎ", "ㅁ", "ㅂ", "ㅂㅅ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
/** 더 적으면 다른 모음이 되는 모음(ㅗ, ㅜ, ㅡ)과, 될 수 있는 모음의 수. "스웨터"를 적을 때 "스우"를 지난다. */
const moreVowels: Record<number, number> = { 8: 3, 13: 3, 18: 1 };
/** 더 적으면 겹받침이 되는 받침(ㄱ, ㄴ, ㄹ, ㅂ)과, 될 수 있는 받침의 수. "밝은"을 적을 때 "발"을 지난다. */
const moreFinals: Record<number, number> = { 1: 2, 4: 2, 8: 7, 17: 1 };
const letters = (from: number, count: number) => `[${String.fromCharCode(from)}-${String.fromCharCode(from + count - 1)}]`;
const startingWith = (initial: string) => letters(FIRST + initials.indexOf(initial) * VOWELS * FINALS, VOWELS * FINALS);

/** 마지막 한글을 아직 다 적지 않은 말에서 이어질 수 있는 글을 찾는 정규식. "슬래"는 "슬랙스", "콭"과 "코ㅌ"은 "코트"가 된다. 이어질 수 없으면 null */
export function unfinishedPattern(text: string): string | null {
  const last = text.slice(-1);
  const before = () => joinedPattern(text.slice(0, -1)) + (text.length > 1 ? "\\s*" : "");
  if (last && initials.includes(last)) return before() + startingWith(last);
  const code = last.charCodeAt(0) - FIRST;
  if (!(code >= 0 && code < initials.length * VOWELS * FINALS)) return null;
  const final = code % FINALS;
  if (final === 0) return before() + letters(FIRST + code, ((moreVowels[(code / FINALS) % VOWELS] ?? 0) + 1) * FINALS);
  const next = finals[final].slice(-1);
  const kept = finals.indexOf(finals[final].slice(0, -1));
  // "코튼"이 "코트 나일론"에 걸리지 않게, 받침이 옮겨 가는 글자는 띄어 있지 않아야 한다.
  const moved = joinedPattern(text.slice(0, -1) + String.fromCharCode(FIRST + code - final + kept)) + startingWith(next);
  return `${before()}${letters(FIRST + code, (moreFinals[final] ?? 0) + 1)}|${moved}`;
}
