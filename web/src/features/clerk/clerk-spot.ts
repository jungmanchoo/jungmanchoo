/** 껄룩이가 가리면 안 되는 것. 좌표는 화면 기준(px)이고, cost가 클수록 먼저 피한다. */
export type Obstacle = { left: number; right: number; cost: number };

// 넓은 단추는 빈 곳을 조금 가려도 읽고 누를 수 있어서, 단추 자리보다 그 이름을 더 피한다.
const COST = { button: 5, buttonName: 10, link: 3, linkName: 4, value: 4, text: 2, small: 1 };
const clerkSelector = 'aside[aria-label="점원 껄룩이"]';

/** 껄룩이가 서는 높이에 보이는 단추, 링크, 글자 줄을 모은다. 비교 화면처럼 끼워 넣은 화면(iframe) 안도 본다. */
export function readObstacles(top: number, bottom: number, page: Document = document, moved = { x: 0, y: 0 }): Obstacle[] {
  const found: Obstacle[] = [];
  const { clientWidth, clientHeight } = page.documentElement;
  const add = (item: Element, { left, right, top: from, bottom: to, width }: DOMRect, cost: number) => {
    if (width < 2 || from + moved.y >= bottom || to + moved.y <= top || right <= 0 || left >= clientWidth) return;
    // 넘기는 목록에서 잘려 나간 것과 접어 둔 것은 그 자리를 짚어도 나오지 않는다.
    const x = (Math.max(left, 0) + Math.min(right, clientWidth)) / 2;
    const y = (Math.max(from, 0, top - moved.y) + Math.min(to, clientHeight, bottom - moved.y)) / 2;
    // 아바타 위의 핏 숫자처럼 누를 수 없게 한 것(pointer-events: none)은 보여도 짚이지 않아서, 숨겼는지만 본다.
    // checkVisibility가 없는 브라우저(Safari 17.3까지)에서는 보이는 것으로 센다.
    const isSeen = page.defaultView!.getComputedStyle(item).pointerEvents === "none"
      ? item.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true
      : page.elementsFromPoint(x, y).some((seen) => item.contains(seen));
    if (isSeen) found.push({ left: left + moved.x, right: right + moved.x, cost });
  };

  for (const item of page.querySelectorAll("button, input, select, textarea, summary, a")) {
    if (item.closest(clerkSelector)) continue;
    // 상품 카드는 커서 조금 가려도 누를 수 있다. 그림만 있는 단추는 가리면 무엇인지 알 수 없다.
    const isNamed = !!item.textContent?.trim() && !item.matches("select, textarea");
    const cost = item.matches("a") ? (item.closest("article") ? COST.small : COST.link + (isNamed ? 0 : COST.linkName)) : COST.button + (isNamed ? 0 : COST.buttonName);
    add(item, item.getBoundingClientRect(), cost);
  }
  // 칸은 넓어도 글자는 한쪽에만 있을 때가 많아서 글자가 차지하는 자리를 줄마다 잰다.
  const texts = page.createTreeWalker(page.body, NodeFilter.SHOW_TEXT);
  const range = page.createRange();
  while (texts.nextNode()) {
    const item = texts.currentNode.parentElement;
    if (!item || !texts.currentNode.nodeValue?.trim() || item.closest(`select, textarea, article a, ${clerkSelector}`)) continue;
    range.selectNodeContents(texts.currentNode);
    const cost = item.closest("button, summary") ? COST.buttonName : item.closest("a") ? COST.linkName : item.closest("footer") ? COST.small : item.closest("dd") ? COST.value : COST.text;
    for (const line of range.getClientRects()) add(item, line, cost);
  }
  for (const frame of page.querySelectorAll("iframe")) {
    const { left, top: from, bottom: to } = frame.getBoundingClientRect();
    // 다른 사이트의 화면은 안을 볼 수 없다(null).
    const inside = frame.contentDocument;
    if (inside?.body && from + moved.y < bottom && to + moved.y > top) found.push(...readObstacles(top, bottom, inside, { x: moved.x + left + frame.clientLeft, y: moved.y + from + frame.clientTop }));
  }
  return found;
}

/** 그 자리에 섰을 때 가리는 것의 합. 꼬리 끝처럼 비어 있는 가장자리는 빼고 센다. */
export const costAt = (x: number, width: number, obstacles: Obstacle[]) =>
  obstacles.reduce((sum, { left, right, cost }) => (right > x + width * 0.08 && left < x + width * 0.95 ? sum + cost : sum), 0);

/** 가장 덜 가리는 자리를 고른다. 비슷하면 꼬리 끝도 걸치지 않고, 원하던 자리에 가까운 곳이다. */
export function pickSpot(wanted: number, width: number, bounds: number, obstacles: Obstacle[]) {
  const last = bounds - width * 1.14; // 꼬리가 잘리지 않을 만큼 남긴다.
  const spots = [Math.max(8, Math.min(wanted, last))];
  for (let x = last; x >= 8; x -= 12) spots.push(x);
  // 꼬리는 보는 쪽에 따라 왼쪽이나 오른쪽으로 몸 밖까지 나온다.
  const tail = width * 0.16;
  let best = { x: wanted, cost: Infinity };
  for (const x of spots) {
    const cost = costAt(x, width, obstacles) + costAt(x - tail, width + tail * 2, obstacles) / 10 + Math.abs(x - wanted) / 1000;
    if (cost < best.cost) best = { x, cost };
  }
  return best.x;
}
