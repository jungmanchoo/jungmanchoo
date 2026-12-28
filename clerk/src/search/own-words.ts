import type { Conditions, Kind } from "../garment.js";
import { kindsOf } from "./conditions.js";
import { readQuery } from "./read-query.js";
import { clausesOf } from "./read-tastes.js";

/*
 * 한 번에 두 가지 옷을 부탁했을 때, 손님의 말에서 한 옷의 이야기만 골라낸다.
 * "10만원 이하 상의랑 5만원 이하 바지"의 5만원을 상의에도 걸면 손님이 말하지 않은 조건이 된다.
 */

/** 검색 하나가 찾는 옷의 종류 */
export type Wanted = { kinds: Kind[]; types: string[] };
export const wantedOf = ({ kinds, types }: Conditions): Wanted => ({ kinds: kinds ?? kindsOf(types) ?? [], types: types ?? [] });

/** 둘 다 자세한 종류를 말했으면 그것으로 견준다. "패딩이랑 무스탕"은 넓게 보면 같은 아우터다. */
const overlaps = (a: Wanted, b: Wanted) =>
  a.types.length > 0 && b.types.length > 0 ? a.types.some((type) => b.types.includes(type)) : a.kinds.some((kind) => b.kinds.includes(kind));

const namedIn = (words: string) => wantedOf(readQuery(words).conditions);
/** 옷 하나의 이야기가 끝나고 다음 옷으로 넘어가는 말. "니트랑", "이하로,", "보여 주고" */
const joins = /(?:이랑|랑|와|과|고|,)$/;
/** 앞에서 말한 옷 모두의 이야기 */
const aboutAll = /둘\s?다|셋\s?다|모두|전부/;

/** 절을 옷마다 다시 나눈다. 아직 옷이 나오지 않은 말은 뒤에 붙인다. "검정이랑 회색 니트"는 니트 하나의 이야기다. */
function partsOf(text: string): string[] {
  return clausesOf(text).flatMap((clause) => {
    const parts: string[] = [];
    let open = "";
    for (const word of clause.split(" ")) {
      open = open ? `${open} ${word}` : word;
      if (joins.test(word) && namedIn(open).kinds.length > 0) { parts.push(open); open = ""; }
    }
    return open ? [...parts, open] : parts;
  });
}

/** mine을 찾는 이야기만 돌려준다. 다른 검색의 옷과 섞여 가를 수 없으면 빈 글이고, 그때는 AI가 읽은 조건을 그대로 믿는다. */
export function ownWords(text: string, mine: Wanted, all: Wanted[]): string {
  const others = all.filter((one) => !overlaps(one, mine));
  return partsOf(text).filter((part) => {
    const named = namedIn(part);
    return named.kinds.length === 0 ? aboutAll.test(part) : overlaps(named, mine) && !others.some((one) => overlaps(one, named));
  }).join(" ");
}
