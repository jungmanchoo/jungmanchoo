/* 임시: 내 스타일의 예시. 체형 분석과 스타일 테스트를 서버에 이으면 이 파일을 지운다(docs/specs/web-v2.md의 "내 스타일"). */

/** at은 사진에서 가운데에 둘 곳이다. 휴대폰에서 다르면 phoneAt에 적는다. */
export type StylePhoto = { src: string; alt: string; at?: string; phoneAt?: string };
const photo = (name: string, alt: string, at?: string, phoneAt?: string): StylePhoto => ({ src: `/v2/photos/style/${name}.webp`, alt, at, phoneAt });

export const reportDate = "2026년 12월 31일";
export const sampleNote = "예시 결과예요. 누가 보아도 같은 리포트가 나와요.";

export const body = {
  name: "웨이브형",
  cover: "목이 길고 어깨가 둥근 웨이브형이에요. 바람에 흔들리는 천이 나오면 어김없이 골랐어요.",
  text: "뼈대가 가늘고 어깨선이 둥글어요. 목은 긴 편이고요. 허리선이 어디 보이느냐에 따라 같은 옷도 다르게 보여서 상의 길이를 제일 먼저 봐야 해요.",
  photo: photo("wave", "리본 블라우스와 허리가 높은 긴 치마", "45% 35%", "45% 18%"),
  figure: photo("figure", "짧은 상의와 허리가 높은 바지를 입은 모습"),
};
export const bodyTypes = [
  { name: "스트레이트형", text: "힘 있는 천으로 똑 떨어지는 옷이 어울려요" },
  { name: "웨이브형", text: "허리선이 높고 부드러운 천으로 된 옷이 어울려요" },
  { name: "내추럴형", text: "넉넉하고 긴 옷, 결이 거친 천이 어울려요" },
];

/** spot은 휴대폰에서 사람 위에 찍는 번호의 자리이고, top은 웹에서 글이 놓이는 높이다(px). */
export const goodPoints = [
  { name: "긴 목선", text: "라운드넥도 리본 타이도 잘 맞아요. 짧은 목걸이를 하면 시선이 얼굴로 와요.", spot: { left: 99, top: 42 }, top: 67 },
  { name: "둥근 어깨선", text: "퍼프나 셔링 소매가 이 선에 제일 잘 얹혀요. 부풀린 폭은 주먹 하나를 넘지 않게요.", spot: { left: 122, top: 55 }, top: 95 },
  { name: "가는 허리", text: "상의를 허리뼈 위에서 끝내세요. 긴 상의라면 앞자락만 넣어도 달라져요.", spot: { left: 83, top: 101 }, top: 181 },
  { name: "부드러운 다리선", text: "허리가 높은 바지나 치마를 입으면 다리가 길게 이어져요.", spot: { left: 119, top: 178 }, top: 303 },
];

export const clothes = {
  title: "짧은 상의, 허리선이 높은 하의",
  photo: photo("len", "허리에서 끝나는 보라색 카디건과 흰 치마", "45% 50%", "45% 32%"),
  texts: [
    "짧게 끝나는 상의와 높게 시작하는 하의. 옷장에서 이 둘을 먼저 짝지어 보세요. 긴 상의를 입는 날에는 앞자락만 넣어서 허리가 어디인지 보여 주면 돼요.",
    "천은 얇고 부드러운 쪽이 좋아요. 두꺼운 코트를 입을 땐 허리끈이 있는 것으로 고르고 안에는 몸에 붙는 옷을 입으세요.",
  ],
  items: [
    { name: "셔링 블라우스", text: "얇은 천으로", photo: photo("blouse", "", "50% 40%") },
    { name: "치마", text: "허리가 높은 것", photo: photo("skirt", "", "50% 30%") },
    { name: "짧은 카디건", text: "허리에서 끝나는 것", photo: photo("cardi", "", "50% 40%") },
  ],
  ways: [
    { name: "1. 볼륨 있는 소매", text: "소매가 화려하면 하의는 단색으로 비워요. 볼 곳이 한 군데라 정돈돼 보여요.", photo: photo("puff", "소매가 부푼 노란 블라우스", "50% 30%") },
    { name: "2. 허리에서 끝나는 카디건", text: "상의가 짧아서 허리 높은 치마가 다 보여요. 안에는 얇은 옷을 입어요.", photo: photo("short", "짧은 분홍 카디건", "20% 20%") },
  ],
};

/** 본인의 사진은 쓰려면 허락이 필요해서 사람이 없는 옷 사진을 둔다. 이름은 얼루어 코리아 2023-04-26 "골격 분석" 기사에 웨이브형으로 나온 사람들이다. */
export const stars = {
  title: "상의가 끝나는 자리를 봐요",
  main: { team: "트와이스", name: "나연", photo: photo("rack", "연보라와 하늘색 옷이 걸린 옷걸이", "50% 100%"), texts: ["얼루어 코리아가 웨이브형으로 소개한 사람이에요. 무대 사진에서 상의가 어디서 끝나는지 보세요.", "허리 위에서 끝나는 옷과 골반까지 내려오는 옷의 느낌이 꽤 달라요."] },
  items: [
    { name: "나연", text: "상의 길이를 보세요", photo: photo("rack", "", "60% 80%") },
    { name: "쯔위", text: "허리선을 보세요", photo: photo("rack2", "", "70% 50%") },
    { name: "강민경", text: "목선을 보세요", photo: photo("rack3", "", "100% 50%") },
  ],
  others: [
    { name: "쯔위", text: "허리 위에서 끝나는 상의를 찾아보세요.", photo: photo("rack2", "", "70% 50%") },
    { name: "강민경", text: "목 주변에 무엇을 더했는지 보세요.", photo: photo("rack3", "", "100% 50%") },
  ],
};

/** 스타일 테스트에서 사진을 고르는 횟수 */
export const testCount = 8;
export const mainLook = {
  name: "로맨틱룩", count: 4, color: "#e68a9c",
  photo: photo("romantic", "레이스 원피스를 입은 로맨틱룩", "45% 40%", "50% 34%"),
  texts: ["레이스와 셔링처럼 부드러운 장식이 들어간 옷차림이에요. 퍼프 소매도 리본도 좋지만 하루에 두 개까지만 하세요.", "소매에 셔링이 있는 흰 상의 하나면 시작할 수 있어요. 늘 입던 청바지와 입으세요."],
  clothes: "셔링 블라우스, 레이스 치마, 짧은 카디건",
};
export const subLooks = [
  { name: "프레피룩", count: 3, color: "#4a93c8", numberColor: "#1b5f92", photo: photo("preppy", "프레피룩", "45% 30%"), text: "미국 동부 학교 교복에서 온 단정한 옷차림이에요. 가진 셔츠 위에 니트 조끼를 겹쳐 입으세요.", clothes: "니트 조끼, 주름치마, 로퍼" },
  { name: "놈코어룩", count: 1, color: "#a39c94", numberColor: "#8b847c", photo: photo("normcore", "놈코어룩", "50% 50%"), text: "흰 티셔츠와 청바지처럼 평범한 옷을 일부러 고르는 옷차림이에요. 앞자락을 넣거나 소매를 한 번 접으세요.", clothes: "흰 티셔츠, 일자 청바지, 회색 운동화" },
];
/** 휴대폰에는 앞의 세 가지만 나온다. */
export const moreLooks = [
  { name: "테일러드룩", text: "몸에 맞게 재단한 재킷과 슬랙스로 반듯하게 입어요.", clothes: "싱글 재킷, 슬랙스, 흰 셔츠", photo: photo("tailored", "테일러드룩", "40% 50%") },
  { name: "애슬레저룩", text: "운동복을 일상에서 편하게 입어요.", clothes: "레깅스, 짧은 바람막이", photo: photo("athl", "애슬레저룩", "55% 50%") },
  { name: "키치룩", text: "튀는 색과 장난스러운 그림을 일부러 섞어 입어요.", clothes: "그림 티셔츠, 색 양말", photo: photo("kitsch", "키치룩", "45% 60%") },
  { name: "히피룩", text: "1960년대 후반처럼 길고 헐렁한 옷을 겹쳐 입어요.", clothes: "긴 원피스, 술 장식 조끼", photo: photo("hippie", "히피룩", "50% 50%") },
  { name: "고스룩", text: "검은 레이스와 가죽으로 어둡고 극적으로 입어요.", clothes: "검은 레이스 상의, 긴 치마", photo: photo("goth", "고스룩", "45% 45%") },
];

export const coverPhoto = photo("cover", "꽃밭에서 흰 레이스 원피스를 입은 로맨틱룩", "45% 60%", "40% 45%");
export const coverProp = photo("prop", "", "50% 45%");
export const lastLines = ["허리선은 높게,", "천은 얇게,", "레이스는", "한 군데만."];
export const lastPhotos = { main: photo("mine", "흰 블라우스에 꽃무늬 치마", "30% 45%", "30% 32%"), side: [photo("flower", "", "50% 40%"), photo("shoes", "", "50% 80%")] };
