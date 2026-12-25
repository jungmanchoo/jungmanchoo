/**
 * 한국어는 조사가 붙어("바지를", "바지는") 띄어쓰기로 자르면 같은 낱말을 놓친다.
 * 두 글자씩 겹쳐 자르면("바지를" -> 바지, 지를) 사전 없이도 같은 부분이 걸리고, 오타가 나도 나머지 글자로 찾는다.
 */
export function tokens(text: string): string[] {
  return text.toLowerCase().replace(/[^0-9a-z가-힣]+/g, " ").split(" ").filter(Boolean)
    .flatMap((word) => (word.length <= 2 ? [word] : Array.from({ length: word.length - 1 }, (_, at) => word.slice(at, at + 2))));
}

/** 뜻을 읽을 글과 낱말을 자를 글은 같은 글이어야 한다. */
export const textOf = (product: { name: string; brand: string; target: string; material: string; type: string; description: string }) =>
  `${product.name} ${product.type} ${product.target} ${product.description} ${product.material} ${product.brand}`;
