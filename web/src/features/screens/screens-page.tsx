"use client";
import Link from "next/link";
import { showLooklog } from "@/features/community/looklog";
import { Page, Part, Tag } from "@/features/shell/parts";
import { useWork } from "@/features/seller/work-store";
import { useLife } from "@/features/shell/life-store";
import { useShop, sampleMember } from "@/features/shell/shop-store";
import { shows } from "@/features/shell/unready";
import { Button } from "@/features/shell/ui";

type Row = [title: string, href: string, features: string, tag?: string];
const groups: { title: string; rows: Row[] }[] = [
  { title: "찾기", rows: [
    ["홈", "/", `넘기는 배너, 바로가기, 취향 맞춤 추천, 랭킹, ${showLooklog ? "룩로그, " : ""}브랜드, 세일, 최근 본 상품, 개인화 끄기`],
    ["새 디자인의 홈", "/v2", "왼쪽 메뉴와 휴대폰 메뉴, 로그인과 스타일 테스트에 따라 달라지는 홈. 코디와 추천은 예시", "만드는 중"],
    ["새 디자인의 목록", "/v2?tab=bottom", "내 사이즈만, 종류, 사이즈, 색상, 가격으로 고르고 정렬하기", "만드는 중"],
    ["새 디자인의 검색", "/v2?q=니트", "검색 결과와 최근, 추천, 인기 검색어", "만드는 중"],
    ["새 디자인의 상품 상세", "/v2/products/slacks", "사이즈와 색상 고르기, 담기, 사이즈표, 리뷰. 룩북은 예시이고 3D 아바타는 준비 중", "만드는 중"],
    ["새 디자인의 예시 상품 상세", "/v2/products/sample/cable", "홈과 채팅에 나오는 예시 옷의 상세. 모두 예시이고 담을 수 없음", "만드는 중"],
    ["새 디자인의 코디", "/v2/outfits/winter-work", "코디의 옷, 룩북에 저장, 비슷한 룩북. 모두 예시이고 한 번에 입어보기는 준비 중", "만드는 중"],
    ["새 디자인의 장바구니", "/v2/cart", "옷 고르기, 수량 바꾸기, 빼고 되돌리기, 품절된 옷", "만드는 중"],
    ["새 디자인의 주문", "/v2/checkout", "배송지, 쿠폰, 결제 방법을 정해 주문하기. 끝나면 주문 완료 화면", "만드는 중"],
    ["새 디자인의 로그인", "/v2/login", "빠진 칸과 틀렸을 때의 안내. 모양만 있고 서버에 잇지 않음", "만드는 중"],
    ["새 디자인의 회원가입", "/v2/join", "칸마다의 안내, 중복 확인, 약관 동의와 전문 보기. 모양만 있고 서버에 잇지 않음", "만드는 중"],
    ["새 디자인의 체형 정보", "/v2/join/body", "가입한 뒤 성별, 키, 몸무게 적기. 저장하지 않음", "만드는 중"],
    ["새 디자인의 스타일 테스트", "/v2/join/style", "사진 두 장에서 고르기를 여덟 번. 고른 것을 저장하지 않음", "만드는 중"],
    ["새 디자인의 스타일 결과", "/v2/join/result", "내 스타일과 끌린 룩. 늘 같은 예시", "만드는 중"],
    ["새 디자인의 체형 촬영", "/v2/join/camera", "외곽선에 맞추는 안내. 카메라를 켜지 않음", "만드는 중"],
    ["새 디자인의 마이페이지", "/v2/me", "주문 내역, 배송 조회, 주문 취소, 반품, 후기 쓰기. 교환은 반품하고 다시 주문하라고 안내", "만드는 중"],
    ["새 디자인의 내가 쓴 후기", "/v2/me?tab=reviews", "쓴 후기 보기와 지우기", "만드는 중"],
    ["새 디자인의 배송지 관리", "/v2/me?tab=addresses", "배송지 추가, 고치기, 지우기. 모양만 있고 저장하지 않음", "만드는 중"],
    ["새 디자인의 결제 정보", "/v2/me?tab=cards", "카드 목록. 예시이고 카드 번호를 받지 않음", "만드는 중"],
    ["새 디자인의 개인정보 수정", "/v2/me?tab=profile", "닉네임, 이름, 전화번호, 비밀번호 칸. 모양만 있고 저장하지 않음", "만드는 중"],
    ["새 디자인의 설정", "/v2/me?tab=settings", "알림, 3D 그래픽, 동의, 회원 탈퇴. 모양만 있음", "만드는 중"],
    ["새 디자인의 내 스타일", "/v2/style", "체형, 끌린 룩, 어울리는 옷의 요약. 결과는 예시이고 저장하지 않음", "만드는 중"],
    ["새 디자인의 내 스타일(테스트만)", "/v2/style?done=test", "스타일 테스트만 했을 때의 모양", "만드는 중"],
    ["새 디자인의 내 스타일(촬영만)", "/v2/style?done=body", "체형 촬영만 했을 때의 모양", "만드는 중"],
    ["새 디자인의 내 스타일(둘 다 아직)", "/v2/style?done=none", "둘 다 하지 않았을 때의 모양", "만드는 중"],
    ["새 디자인의 스타일 리포트", "/v2/style/report", "열 장을 옆으로 넘겨 보기, 목차. 모두 예시", "만드는 중"],
    ["새 디자인의 룩로그", "/v2/looklog", "비슷한 체형과 스타일, 입는 날로 고르고 정렬하기. 사람과 옷은 모두 예시", "만드는 중"],
    ["새 디자인의 룩로그(상품에서)", "/v2/looklog?item=cable", "상품 상세의 룩 더 보기로 왔을 때. 그 옷을 입은 룩만", "만드는 중"],
    ["새 디자인의 룩로그(코디에서)", "/v2/looklog?outfit=winter-work", "코디에서 왔을 때의 모양. 코디 화면은 아직 없음", "만드는 중"],
    ["새 디자인의 룩 상세", "/v2/looklog/a", "사진의 점을 눌러 입은 옷 보기, 좋아요", "만드는 중"],
    ["새 디자인의 룩 올리기", "/v2/looklog/new", "소개 글, 태그, 함께 보여줄 옷, 닉네임 확인. 이 탭에서만 보임", "만드는 중"],
    ["새 디자인의 채팅 목록", "/v2/chat", "지난 대화와 대화나 옷 검색. 대화는 예시이고 껄룩이 서버에 잇지 않음", "만드는 중"],
    ["새 디자인의 새 채팅", "/v2/chat/new", "질문을 적거나 골라서 대화 시작하기", "만드는 중"],
    ["새 디자인의 대화", "/v2/chat/date", "껄룩이의 추천, 상품 상세 창, 이 대화의 옷. 모두 예시", "만드는 중"],
    ["새 디자인의 내 옷장", "/v2/closet", "옷을 눌러 갈아입기, 색과 사이즈, 포즈, 착용감, 껄룩이와 대화. 모두 예시이고 3D 아바타에 잇지 않음", "만드는 중"],
    ["새 디자인의 AR 거울", "/v2/closet?view=ar", "거울 모드의 단추와 말로 묻기. 사진이 예시로 나오고 카메라는 켜지 않음", "만드는 중"],
    ["껄룩이", "/", `모든 쇼핑 화면을 같이 다니는 점원. 말로 옷 찾기, 옷과 사이즈 가리키기, 상품 질문에 답하기, 담기와 입어 보기 돕기${shows.askSeller ? ", 모르면 판매자에게 묻기" : ""}`, "팀이 정할 것"],
    ["옷 목록", "/list/all", "종류, 브랜드, 가격, 색으로 고르기, 순서, 내가 입은 모습으로 보기, 이어서 불러오기"],
    ["검색", "/search", "자동 완성, 최근 검색"],
    ...(shows.photoSearch ? [["사진으로 찾기", "/photo", "사진과 비슷한 옷 찾기"] as Row] : []),
    ["브랜드", "/brand/느린오후", "브랜드 소개, 거래 기록으로 붙는 태그(치수 정확, 사이즈 반품 적음, 피팅 인기, 단골 많음, 빠른 출발, 답변 빠름, 신규 입점)와 스타일 태그, 브랜드 찜하기"],
    ...(shows.today ? [["오늘 뭐 입지", "/today", "날씨와 가는 곳에 맞춘 한 벌"] as Row] : []),
    ["추구미 찾기", "/taste", "다섯 번 골라 좋아하는 스타일 찾기"],
    ["스타일 입기", "/styles", "느낌별 코디를 내 몸에 입히기"],
  ] },
  { title: "입어 보기", rows: [
    ["가입", "/join", "추구미 고르기, 키와 몸무게로 치수 어림, 좋아하는 핏, 추구미와 체형은 건너뛰기"],
    ["체형 리포트", "/report", "내 아바타, 치수 고치기, 종류별 맞는 사이즈, 사진으로 재기", "체형 담당"],
    ["옷 자세히 보기", "/products/slacks", `맞는 사이즈와 이유, 사이즈 두 개 비교, 부위별 핏, 밑단 수선, 남은 재고, ${shows.alerts ? "재입고 알림, " : ""}예약 판매, 후기 요약, 질문`],
    ["내 옷장", "/closet", `여러 벌 겹쳐 입기, 룩북, 동작과 장소와 조명, 웹캠으로 입어 보기, ${shows.friends ? "친구와 함께 입기, " : ""}반품 신청`, "3D 담당"],
    ["입던 옷 추가하기", "/closet/add", "사진으로 옷장에 넣기"],
    ...(showLooklog ? [["룩로그", "/community", "잡지와 다이어리처럼 붙인 사람들의 룩, 마네킹과 AR, 종이 고르기, 자랑하기, 숏폼, 댓글, 좋아요, 신고", "팀이 정할 것"] as Row] : []),
  ] },
  { title: "사고 받기", rows: [
    ["장바구니", "/cart", "고른 옷만 주문하기, 수선 길이 바꾸기"],
    ["주문하기", "/checkout", "받을 곳, 수선 맡길 곳, 쿠폰, 결제 방법, 두 번 결제 막기"],
    ...(shows.gift ? [["선물하기", "/gift/knit", "사이즈를 몰라도 보내기, 받는 사람이 고르기"] as Row] : []),
    ...(shows.gift ? [["선물 받기", "/gift/open", "내 치수로 고르기, 안 맞으면 비슷한 옷으로 바꾸기"] as Row] : []),
    ["수선 / 맞춤 제작", "/care", "수선 / 맞춤 제작"],
  ] },
  { title: "마이페이지", rows: [
    ["로그인", "/login", "이메일과 간편 로그인 모양"],
    ["마이페이지", "/me", "내 체형, 추구미, 쇼핑과 기록 한곳에 모으기"],
    ["주문 내역", "/me/orders", "배송 단계, 주문 취소, 반품, 후기 쓰기"],
    ...(shows.friends ? [["친구", "/me/friends", "초대, 아바타 보여 주기 허락, 함께 입기"] as Row] : []),
    ["쿠폰", "/me/coupons", "가진 쿠폰, 브랜드 쿠폰 받기"],
    ["결제 정보", "/me/pay", "자주 쓰는 결제 방법, 받을 곳"],
    ["수선 / 맞춤 제작", "/me/repairs", "맡긴 옷 보기"],
    ...(shows.gift ? [["선물", "/me/gifts", "보낸 선물의 상태"] as Row] : []),
    ["내가 쓴 후기", "/me/reviews", "후기 보기와 지우기"],
    ...(showLooklog ? [["내 룩로그", "/me/posts", "올린 모습 모아 보기"] as Row] : []),
    ...(shows.askSeller ? [["내 질문", "/me/questions", "판매자에게 물은 것과 답"] as Row] : []),
    ["껄룩이가 기억하는 취향", "/me/memories", "껄룩이에게 기억해 달라고 한 취향 보기와 지우기"],
    ...(shows.alerts ? [["알림", "/alerts", "알림함, 받을 시각과 종류 고르기, 재입고 기다리기"] as Row] : []),
  ] },
  { title: "판매자", rows: [
    ["할 일", "/seller", "입점 신청, 오늘 할 일, 내 옷 목록, 재고 고치기, 3D 준비 단계, 받을 돈"],
    ["한 벌 올리기", "/seller/new", "사진과 메시지를 읽어 상품 칸 채우기, 이상한 치수 되묻기"],
    ["여러 벌 올리기", "/seller/many", "24벌을 한 번에 읽고 빠진 것만 묻기"],
    ["주문과 배송", "/seller/orders", "준비, 택배사에 보내기, 취소된 주문"],
    ["내 사이트에서 가져오기", "/seller/import", "사이트 주소 넣기, 본인 사이트 확인, 가져올 옷 고르기, 빠진 것만 답하기, 못 가져왔을 때 다시 하기"],
    ["반품", "/seller/returns", "안 맞은 곳을 보고 받을지 정하기, 손님에게 묻기"],
    ["질문", "/seller/questions", "뜻이 같은 질문 묶기, 한 번에 답하기"],
    ["후기", "/seller/reviews", "답글, 거짓 후기 신고"],
    ["입어 본 기록", "/seller/insights", "본 사람부터 산 사람까지, 안 산 이유, 사이즈별 만들 벌 수, 비슷한 옷 가격"],
    ["할인과 예약", "/seller/deals", "여러 벌 한 번에 할인, 예약 판매, 쿠폰"],
    ["브랜드 페이지", "/seller/brand", "배너 사진과 소개 바꾸기"],
    ["협력업체", "/seller/partners", "택배, 수선, 창고"],
  ] },
  { title: "운영자", rows: [
    ["할 일", "/ops", "입점 승인, 위험한 상품 먼저 보기, 정산"],
    ["이상 거래", "/ops/deals", "몰아 사기, 잦은 반품, 자기 옷 사기, 보류한 주문을 손님과 판매자에게 알리기"],
    ["신고", "/ops/reports", "거짓 후기와 글 숨기기"],
    ["회원", "/ops/members", "회원 찾기, 이용 멈추기"],
    ["쿠폰과 새 가게", "/ops/events", "쿠폰, 체형별 맞는 옷 비율, 새 가게 자리"],
  ] },
];
const shells = [
  ["사이트에서 가져오기", "어떤 주소를 넣어도 정해 둔 예시 옷이 나와요. closed.test, unproven.test, empty.test를 넣으면 못 가져왔을 때의 화면이 나와요."],
  ["AI", "껄룩이, 상품 읽기, 후기 요약, 사진 찾기는 정해 둔 답과 낱말 규칙으로 움직여요."],
  ["3D와 AR", "그림 마네킹이 자리를 맡고 있어요. 걷기와 앉기는 3D 담당의 결과가 들어올 자리예요."],
  ["사진으로 체형 재기", "사진 넣는 칸만 있어요. 치수는 키와 몸무게로 어림한 값이에요."],
  ["입어 본 기록, 이상 거래, 회원", "정해 둔 예시 숫자를 보여 줘요."],
  ["로그인, 결제, 배송", "누르면 다음 화면으로 넘어가기만 해요."],
  ["서버와 알림 발송", "모든 값은 이 브라우저에만 저장돼요."],
];
const left = [
  ["뷰티, 네일, 액세서리, 신발, 얼굴 인식", "지금은 옷에 집중하기로 했어요."],
  ["라이브 방송", "하지 않기로 했어요."],
  ["또껄룩(중고 거래)", "새 옷을 파는 판매자에게 도움이 되지 않아 뺐어요."],
  ["AI 가상 손님", "껄룩이로 바꿨어요."],
  ["적립금과 결제용 재화", "팀이 아직 정하지 않았어요."],
  ["3D 변환 요금과 정산 비율", "팀이 아직 정하지 않았어요."],
  ["가입할 때 사진 꼭 받기, 화면을 막는 팝업", "하지 않기로 했어요."],
];

const Pairs = ({ rows }: { rows: string[][] }) => <dl className="border-t-2 border-ink">{rows.map(([name, why]) => <div key={name} className="grid gap-x-6 border-b border-stone-200 py-3 sm:grid-cols-[280px_1fr]"><dt className="font-bold">{name}</dt><dd>{why}</dd></div>)}</dl>;

export function ScreensPage() {
  const { member, join } = useShop();
  const { shop, openSampleShop } = useWork();
  const count = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const isReady = !!member && !!shop;
  return (
    <Page title={`화면 ${count}개`} action={<div className="flex flex-wrap gap-2"><Button tone="line" onClick={() => { useShop.getState().reset(); useWork.getState().reset(); useLife.getState().reset(); }}>처음부터 다시 해 보기</Button><Button disabled={isReady} onClick={() => { if (!member) join(sampleMember); if (!shop) openSampleShop(); }}>{isReady ? "다 채웠어요" : "손님과 가게 채우기"}</Button></div>}>
      {groups.map(({ title, rows }) => <Part key={title} title={`${title} ${rows.length}`}><ul className="border-t-2 border-ink">{rows.map(([name, href, features, tag]) => <li key={name}><Link href={href} className="grid gap-x-6 border-b border-stone-200 py-3 hover:bg-sunlight sm:grid-cols-[180px_1fr_auto]"><b className="text-lg underline underline-offset-4">{name}</b><span>{features}</span>{tag && <span className="max-sm:mt-1"><Tag tone={tag === "팀이 정할 것" ? "alert" : "sun"}>{tag}</Tag></span>}</Link></li>)}</ul></Part>)}
      <Part title="모양만 있는 것"><Pairs rows={shells} /></Part>
      <Part title="넣지 않은 기능"><Pairs rows={left} /></Part>
    </Page>
  );
}
