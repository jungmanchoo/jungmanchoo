import { create } from "zustand";
import { sampleMember } from "@/features/shell/shop-store";

/* 임시: 로그인과 가입을 서버에 이으면 이 파일을 지운다(docs/specs/web-v2.md의 "로그인, 가입"). */

/** 화면을 바로 넘겨 볼 수 있게 칸에 미리 적어 두는 값 */
export const sampleLogin = { email: "name@example.com", password: "12345678" };
export const sampleJoin = { ...sampleLogin, name: sampleMember.name, nickname: "", birth: "20010315" };
export const sampleBody = { sex: sampleMember.info.sex, heightCm: String(sampleMember.info.heightCm), weightKg: String(sampleMember.info.weightKg) };

/** 이 이메일로 로그인하면 틀렸을 때의 모양이, 가입하면 이미 가입한 때의 모양이 나온다. 나머지는 모두 맞다고 본다. */
export const takenEmail = "used@example.com";
/** 가입할 때 이미 쓰고 있는 닉네임의 모양이 나온다. */
const takenNickname = "니트조아";
/** 비우면 정해 주는 이름을 쓰니 괜찮다. */
export const nicknameProblem = (nickname: string) => (nickname && (nickname.length < 2 || nickname.length > 12) ? "2자에서 12자 사이로 적어주세요" : nickname === takenNickname ? "이미 쓰고 있는 닉네임이에요" : undefined);

/** 가입하는 동안만 기억하는 것. 새로고침하면 지워진다. */
export const useJoining = create<{ /** 가입할 때 체형 정보에 동의했는지 */ agreedBody: boolean; /** 체형 정보를 적었는지 */ hasBody: boolean }>()(() => ({ agreedBody: false, hasBody: false }));

/* 스타일 테스트. 어떤 스타일을 넣고 어떻게 정할지는 팀이 아직 정하지 않았다. */

type StylePhoto = { name: string; photo: string; /** 배경이 없는 사진의 뒤에 까는 색 */ back?: string };
const at = (name: string) => `/v2/photos/${name}.webp`;
/** 피그마에는 스트릿, 포멀, 로맨틱, 프레피의 사진만 있다. 나머지는 홈의 모델 사진으로 채웠고 그 스타일의 사진이 아니다. */
const styles = {
  minimal: { name: "미니멀", photo: at("hero-left"), back: "#a9c4da" },
  colorblock: { name: "컬러블록", photo: at("member-left"), back: "#b9d3c2" },
  casual: { name: "캐주얼", photo: at("look3"), back: "#d8cbb4" },
  classic: { name: "클래식", photo: at("look1"), back: "#c3cbb6" },
  street: { name: "스트릿", photo: at("style-street") },
  formal: { name: "포멀", photo: at("style-formal") },
  vintage: { name: "빈티지", photo: at("wear-blazer"), back: "#d9c9a8" },
  modern: { name: "모던", photo: at("member-right"), back: "#b5bfc9" },
  sporty: { name: "스포티", photo: at("look5"), back: "#c9d2dd" },
  romantic: { name: "로맨틱", photo: at("style-romantic") },
  preppy: { name: "프레피", photo: at("style-preppy") },
  workwear: { name: "워크웨어", photo: at("look4"), back: "#c8bda9" },
  natural: { name: "내추럴", photo: at("hero-right"), back: "#cfd3c0" },
  chic: { name: "시크", photo: at("guest-left"), back: "#b9b3bf" },
  layered: { name: "레이어드", photo: at("look2"), back: "#b9c6cf" },
} satisfies Record<string, StylePhoto>;

/** 문항은 와이어프레임의 여덟 쌍이다. */
export const stylePairs: [StylePhoto, StylePhoto][] = [
  [styles.minimal, styles.colorblock], [styles.casual, styles.classic], [styles.street, styles.formal], [styles.vintage, styles.modern],
  [styles.sporty, styles.romantic], [styles.preppy, styles.workwear], [styles.natural, styles.chic], [styles.minimal, styles.layered],
];

/** 피그마의 결과 한 가지. 무엇을 골라도 같다. */
export const styleResult = {
  count: "여덟 번 중 네 번 골랐어요", name: "로맨틱룩", photo: at("style-romantic"), clothes: "셔링 블라우스, 레이스 치마, 짧은 카디건",
  text: "레이스, 리본, 꽃무늬처럼 부드럽고 섬세한 요소가 중심이에요. 처음이라면 블라우스 하나만 로맨틱하게 고르고 나머지는 단순하게 입어보세요.",
  others: [
    { name: "프레피룩", count: "3번 골랐어요", photo: at("style-preppy"), text: "학교 교복에서 온 단정한 옷차림이에요. 셔츠 위에 짧은 니트 조끼를 입어보세요.", clothes: "니트 조끼, 주름치마, 로퍼" },
    { name: "놈코어룩", count: "1번 골랐어요", photo: at("style-normcore"), text: "꾸미지 않은 듯 편안한 옷차림이에요. 티셔츠 앞자락만 살짝 넣어보세요.", clothes: "흰 티셔츠, 청바지" },
  ],
};
