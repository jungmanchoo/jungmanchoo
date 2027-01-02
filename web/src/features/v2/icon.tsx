type IconName = "home" | "chat" | "closet" | "style" | "looklog" | "bag" | "fold" | "menu" | "search" | "plus" | "plus-big" | "mic" | "send" | "prev" | "more" | "next" | "hanger" | "bookmark" | "bag-line" | "pose" | "tuck" | "feel" | "camera" | "wardrobe" | "dots";

/** 피그마에서 받은 아이콘. 색은 글자색을 따르고, 크기는 className으로 정한다. */
export const Icon = ({ name, className = "size-[22px]" }: { name: IconName; className?: string }) => (
  <span aria-hidden className={`block shrink-0 bg-current ${className}`} style={{ mask: `url(/v2/icons/${name}.svg) center / contain no-repeat` }} />
);
