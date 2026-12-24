import type { Ref } from "react";
import { type Drawing, VIEW } from "./clerk-rig";
import { tapeStyle } from "./clerk-face";

const ink = "#141316";
const line = { fill: "none", stroke: "#4a4752", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const skull = "M-74 4C-74-36-50-66 0-67C50-66 74-36 74 4C74 48 42 72 0 72C-42 72-74 48-74 4Z";
const ear = "M-71-14C-68-46-64-66-58-84C-53-102-40-102-31-88C-25-78-19-70-8-60Z";
const inner = "M-53-60C-51-72-48-79-44-78C-40-77-36-68-32-61C-40-60-47-58-53-53Z";
const part = (name: string) => ({ "data-part": name });

/** 움직이는 껄룩이. 조각의 모양은 draw가 만들고 paint가 넣는다. */
export function ClerkBody({ ref, className = "" }: { ref?: Ref<SVGSVGElement>; className?: string }) {
  return (
    <svg ref={ref} viewBox={`${VIEW.left} ${VIEW.top} ${VIEW.width} ${VIEW.height}`} aria-hidden className={`overflow-visible ${className}`}>
      <ellipse {...part("shadow")} rx="112" ry="8" fill={ink} />
      <g {...part("shelf")}><rect x="-150" y="0" width="300" height="20" rx="6" fill="#ffd95a" stroke={ink} strokeWidth="5" /><path d="M-138 7H140" stroke="#9a7410" strokeWidth="9" strokeDasharray="3 11" /></g>
      <g fill="#fff" stroke="#fff" strokeWidth="13" strokeLinejoin="round">
        <path {...part("halo")} /><g {...part("haloHead")}><path d={skull} />{[1, -1].map((side) => <path key={side} d={ear} transform={`scale(${side} 1)`} />)}</g>
      </g>
      <path {...part("far")} fill="#2b2931" />
      <path {...part("tailBehind")} fill={ink} /><path {...part("body")} fill={ink} />
      <path {...part("back")} fill={ink} /><path {...part("backEdge")} {...line} />
      <g {...part("laptop")} strokeLinejoin="round" strokeLinecap="round"><path d="M-134-7L-160-84" stroke="#fff" strokeWidth="24" /><path d="M-134-7L-160-84" stroke={ink} strokeWidth="15" /><path d="M-134-7L-160-84" stroke="#dcd8d2" strokeWidth="6" /><rect x="-142" y="-13" width="92" height="13" rx="5" fill="#dcd8d2" stroke={ink} strokeWidth="5" /></g>
      <path {...part("front")} fill={ink} /><path {...part("frontEdge")} {...line} />
      <path {...part("tailBefore")} fill={ink} /><path {...part("tailEdge")} {...line} />
      <g fill="none" strokeLinejoin="round"><path {...part("scarf")} {...tapeStyle.band} /><path {...part("scarfMarks")} {...tapeStyle.marks} /></g>
      <g {...part("head")}>
        {(["earLeft", "earRight"] as const).map((name, index) => <g key={name} {...part(name)}><g transform={`scale(${index ? -1 : 1} 1)`}><path d={ear} fill={ink} /><path d={inner} fill="#ff9dba" stroke="#ff9dba" strokeWidth="5" strokeLinejoin="round" /></g></g>)}
        <path d={skull} fill={ink} />
        <g {...part("eyes")}>{[-30, 30].map((x) => <circle key={x} cx={x} cy="-4" r="21" fill="#4fd35a" />)}<g {...part("pupils")}>{[-30, 30].map((x) => <g key={x}><circle cx={x} cy="-4" r="11.4" fill={ink} /><circle cx={x + 4} cy="-8" r="3" fill="#fff" /></g>)}</g></g>
        <g {...part("lids")} fill="none" stroke="#7fdc86" strokeWidth="5" strokeLinecap="round">{[-30, 30].map((x) => <path key={x} d={`M${x - 16} -2Q${x} 10 ${x + 16} -2`} />)}</g>
        <g {...part("smile")} fill="none" stroke="#7fdc86" strokeWidth="5.5" strokeLinecap="round">{[-30, 30].map((x) => <path key={x} d={`M${x - 16} 4Q${x} -16 ${x + 16} 4`} />)}</g>
        <g {...part("glasses")} fill="none" stroke="#ffd95a" strokeWidth="6" strokeLinecap="round">{[-31, 31].map((x) => <circle key={x} cx={x} cy="-4" r="27" />)}<path d="M-5-8Q0-13 5-8M-58-8L-70-14M58-8L70-14" /></g>
        <g {...part("mouth")}><path d="M-17 0C-17-6 17-6 17 0C19 24 10 36 0 36C-10 36-19 24-17 0Z" fill="#c8415f" /><ellipse cy="25" rx="10" ry="9" fill="#ff9dba" /><path d="M-13-2L-9 8L-5-3M13-2L9 8L5-3" fill="#fff" /></g>
        <path {...part("tongue")} d="M-8 0H8V12A8 8 0 0 1-8 12Z" fill="#ff8fae" />
      </g>
      <path {...part("over")} fill={ink} /><path {...part("overEdge")} {...line} />
      <g {...part("pad")} fill="#ff9dba"><circle r="21" fill={ink} stroke="#4a4752" strokeWidth="3" /><path d="M0-1C9-1 15 6 14 12C12 19 5 16 0 16C-5 16-12 19-14 12C-15 6-9-1 0-1Z" /><circle cx="-13" cy="-5" r="4.6" /><circle cx="-5" cy="-12" r="4.8" /><circle cx="5" cy="-12" r="4.8" /><circle cx="13" cy="-5" r="4.6" /></g>
      <g fill="none"><path {...part("hang")} {...tapeStyle.band} /><path {...part("hangMarks")} {...tapeStyle.marks} /></g>
    </svg>
  );
}

const cache = new WeakMap<SVGSVGElement, Map<string, Element>>();
export function paint(svg: SVGSVGElement, drawing: Drawing) {
  let parts = cache.get(svg);
  if (!parts) cache.set(svg, parts = new Map([...svg.querySelectorAll("[data-part]")].map((item) => [item.getAttribute("data-part")!, item])));
  for (const name in drawing) for (const key in drawing[name]) parts.get(name)?.setAttribute(key, drawing[name][key]);
}
