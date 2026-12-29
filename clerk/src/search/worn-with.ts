import type { Kind } from "../garment.js";
import { kindsOf } from "./conditions.js";
import { readQuery } from "./read-query.js";
import { garmentWords } from "./words.js";

/*
 * 보고 있는 옷과 함께 입을 옷을 찾는 말.
 * AI는 어울리는 옷을 찾으면서 보고 있는 옷의 번호나 찾을 종류를 가끔 빠뜨린다. 지시문을 조금만 고쳐도 빠뜨리는 때가 달라져서 코드가 채운다.
 */

/** 옷에서 어느 자리인지와 거기 입을 옷. "위에"는 바지에는 윗옷도 겉옷도 되지만, 윗옷에는 겉옷뿐이다. "5만원 아래로"와 "위에 있는 거"는 자리가 아니다. */
const wears = "[^.?!]{0,8}(?:입|걸[치칠쳐]|받쳐|뭐|뭘|무엇|어울|매치|코디)";
const places: { said: RegExp; kinds: Kind[] }[] = [
  { said: new RegExp(`(?<![가-힣])겉에${wears}`), kinds: ["outer"] },
  { said: new RegExp(`(?<![가-힣])(?:안|속)에${wears}`), kinds: ["top"] },
  { said: new RegExp(`(?<![가-힣])(?:밑|아래)(?:에|엔|에는|는)(?![가-힣])${wears}|(?<![가-힣])아래(?:쪽|가|를|도|만)`), kinds: ["pants", "skirt"] },
  { said: new RegExp(`(?<![가-힣])위(?:에|엔|에는|는)(?![가-힣])${wears}|(?<![가-힣])위쪽`), kinds: ["top", "outer"] },
];
/** 자리를 가리키지는 않지만 겉옷에만 쓰는 말. "졸업식 때 걸칠 코트"처럼 보고 있는 옷과 상관없을 때도 쓴다. */
export const wrap = { said: /걸[치칠쳐]/, kinds: ["outer"] satisfies Kind[] };
/** 보고 있는 옷을 가리키며 "이거랑", "이 바지에"라고 하거나, 무엇에 맞출지 말하지 않고 "어울리는 바지"라고 한다. "이 날씨에"와 "결혼식에 어울리는"은 아니다. */
const thisOne = `이거|이것|요거|얘|여기|(?:이|요) ?(?:${garmentWords.join("|")}|옷|색|색깔|느낌|디자인|스타일|상품|제품)`;
const withThis = new RegExp(`(?<![가-힣])(?:${thisOne})(?:에다가?|에|엔|이?랑|하고|와|과)(?![가-힣])(?! ?있)|^(?:이거 ?)?(?:잘 )?(?:어울리는|받쳐 ?입을|같이 ?입을|함께 ?입을|매치할|코디할)`);
/** 이 옷 대신 입을 옷을 찾는 말 */
const instead = /비슷|닮|똑같|같은|말고|대신|보다/;

const kindsIn = (words: string) => { const { kinds, types } = readQuery(words).conditions; return kinds ?? kindsOf(types) ?? []; };

/** 보고 있는 옷(base)과 함께 입을 옷을 찾는 말인지. 다른 옷에 맞추는 말("셔츠 안에 입을 거")이면 아니다. */
export function isWornWith(text: string, base: Kind): boolean {
  if (instead.test(text)) return false;
  const pointed = withThis.exec(text);
  const at = pointed ? pointed.index + pointed[0].length : places.map(({ said }) => text.search(said)).find((one) => one >= 0);
  if (at === undefined) return false;
  const named = kindsIn(text.slice(0, at));
  return named.length === 0 || named.includes(base);
}

/** 손님이 말한 자리에 입을 종류. 자리를 말하지 않았으면 options 모두 */
export function kindsForPlace(text: string, options: Kind[]): Kind[] {
  const place = [wrap, ...places].find(({ said }) => said.test(text));
  const kinds = options.filter((kind) => place?.kinds.includes(kind));
  return kinds.length > 0 ? kinds : options;
}
