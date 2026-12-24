const head = "M-74 4C-74-30-66-58-58-84C-53-102-40-102-31-88C-24-76-17-67 0-67C17-67 24-76 31-88C40-102 53-102 58-84C66-58 74-30 74 4C74 48 42 72 0 72C-42 72-74 48-74 4Z";
const ear = "M-53-60C-51-72-48-79-44-78C-40-77-36-68-32-61C-40-60-47-58-53-53Z";

/** 줄자 목도리의 바탕과 눈금 */
export const tapeStyle = { band: { stroke: "#ffd95a", strokeWidth: 20, strokeLinecap: "round" }, marks: { stroke: "#9a7410", strokeWidth: 8.4, strokeDasharray: "2.6 11.4" } } as const;

/** look은 눈동자를 옮기는 거리 */
export const Head = ({ look = { x: 0, y: 0 } }: { look?: { x: number; y: number } }) => (
  <>
    <path d={head} fill="#141316" />
    {[1, -1].map((side) => <path key={side} d={ear} transform={`scale(${side} 1)`} fill="#ff9dba" stroke="#ff9dba" strokeWidth="5" strokeLinejoin="round" />)}
    {[-30, 30].map((x) => <g key={x}><circle cx={x} cy="-4" r="21" fill="#4fd35a" /><circle cx={x} cy="-4" r="10.9" fill="#141316" style={{ transform: `translate(${look.x}px, ${look.y}px)`, transition: "transform 0.15s" }} /></g>)}
    <g className="clerk-blink">{[-30, 30].map((x) => <circle key={x} cx={x} cy="-4" r="22" fill="#141316" />)}</g>
  </>
);

/** 점원 껄룩이의 얼굴. 말을 걸거나 답하는 자리에 쓴다. */
export const ClerkFace = ({ className = "size-11" }: { className?: string }) => (
  <svg viewBox="-88 -104 176 184" aria-hidden className={`shrink-0 ${className}`}><Head /></svg>
);

const tape = "M204 254C240 290 304 290 340 254M310 280C320 306 318 334 324 366";

/** 손을 흔드는 껄룩이. 첫 화면에서 인사할 때 쓴다. */
export const ClerkHello = ({ className = "" }: { className?: string }) => (
  <svg viewBox="64 86 400 372" role="img" aria-label="손을 흔드는 점원 껄룩이" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M272 222C196 222 164 330 164 410C164 446 184 456 214 456L336 456C368 456 386 444 386 410C386 330 350 222 272 222Z" fill="#141316" />
    <path d="M350 424C390 430 420 432 452 420" stroke="#141316" strokeWidth="32" />
    <path d="M210 332C166 330 132 304 118 264" stroke="#141316" strokeWidth="42" />
    <circle cx="116" cy="256" r="29" fill="#141316" />
    <path d={tape} stroke="#ffd95a" strokeWidth="20" />
    <path d={tape} stroke="#9a7410" strokeWidth="8.4" strokeDasharray="2.6 11.4" strokeLinecap="butt" />
    <g transform="translate(272 200)"><Head /></g>
    <g transform="translate(116 257) rotate(-10) scale(1.15)" fill="#ff9dba">
      <path d="M0-1C9-1 15 6 14 12C12 19 5 16 0 16C-5 16-12 19-14 12C-15 6-9-1 0-1Z" />
      <ellipse cx="-16" cy="-5" rx="4.8" ry="6" transform="rotate(-25 -16 -5)" /><ellipse cx="-6" cy="-13" rx="5" ry="6.4" /><ellipse cx="6" cy="-13" rx="5" ry="6.4" /><ellipse cx="16" cy="-5" rx="4.8" ry="6" transform="rotate(25 16 -5)" />
    </g>
    <g transform="translate(372 122)" fill="#141316"><ellipse rx="5.5" ry="12" transform="rotate(32)" /><ellipse cx="21" cy="20" rx="5.5" ry="12" transform="rotate(66 21 20)" /></g>
  </svg>
);

/** 찾는 옷이 없어서 안절부절못하는 껄룩이. 두 손으로 머리를 감싸고 눈을 이리저리 굴린다. */
export const ClerkPanic = ({ className = "" }: { className?: string }) => (
  <svg viewBox="66 40 412 420" role="img" aria-label="옷이 없어 안절부절못하는 점원 껄룩이" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="272" cy="452" rx="126" ry="7" fill="#e4e0d8" />
    <g className="clerk-shake">
      <path d="M272 222C196 222 164 330 164 410C164 446 184 456 214 456L336 456C368 456 386 444 386 410C386 330 350 222 272 222Z" fill="#141316" />
      <path d="M364 432C408 440 440 420 430 388C424 368 446 358 456 372" stroke="#141316" strokeWidth="28" />
      <path d={tape} stroke="#ffd95a" strokeWidth="20" />
      <path d={tape} stroke="#9a7410" strokeWidth="8.4" strokeDasharray="2.6 11.4" strokeLinecap="butt" />
      <g transform="translate(272 194) scale(1.14)">
        <path d={head} fill="#141316" />
        {[1, -1].map((side) => <path key={side} d={ear} transform={`scale(${side} 1)`} fill="#ff9dba" stroke="#ff9dba" strokeWidth="5" strokeLinejoin="round" />)}
        {[-29, 29].map((x) => <circle key={x} cx={x} cy="-2" r="22" fill="#4fd35a" />)}
        <g className="clerk-eyes">{[-29, 29].map((x) => <g key={x}><circle cx={x} cy="-2" r="7" fill="#141316" /><circle cx={x + 2.5} cy="-5" r="2" fill="#fff" /></g>)}</g>
        <path d="M-46-28L-20-38M46-28L20-38" stroke="#f4f1ea" strokeWidth="5" />
        <path d="M-17 38Q-11.5 30-6 38T5 38T16 38" stroke="#f4f1ea" strokeWidth="5" />
      </g>
      {[1, -1].map((side) => <g key={side} transform={`translate(272 0) scale(${side} 1)`}>
        <path d="M66 312C122 306 138 268 104 226" stroke="#38353c" strokeWidth="44" />
        <path d="M66 312C122 306 138 268 104 226" stroke="#141316" strokeWidth="38" />
        <circle cx="94" cy="216" r="27" fill="#141316" stroke="#38353c" strokeWidth="3" />
        <g transform="translate(93 217) rotate(-28)" fill="#ff9dba"><path d="M0-1C9-1 15 6 14 12C12 19 5 16 0 16C-5 16-12 19-14 12C-15 6-9-1 0-1Z" /><ellipse cx="-14" cy="-5" rx="4.5" ry="5.5" /><ellipse cx="-5" cy="-12" rx="4.5" ry="5.8" /><ellipse cx="6" cy="-12" rx="4.5" ry="5.8" /><ellipse cx="15" cy="-5" rx="4.5" ry="5.5" /></g>
      </g>)}
    </g>
    {[[404, 118, 1], [440, 166, 0.75], [130, 104, 0.85]].map(([x, y, size], index) => <path key={x} className="clerk-sweat" style={{ animationDelay: `${index * 0.35}s` }} transform={`translate(${x} ${y}) scale(${size})`} d="M0-20C9-6 13 1 13 9A13 13 0 0 1-13 9C-13 1-9-6 0-20Z" fill="#74bdf0" stroke="#3b86bd" strokeWidth="3" />)}
    <g stroke="#a87b51" strokeWidth="7" transform="translate(110 398) rotate(-10)"><path d="M0-22C0-36 18-34 14-24C11-16 0-16 0-6L-42 22L42 22L0-6" /></g>
  </svg>
);

/** 빈 장바구니를 들고 안을 들여다보는 껄룩이. 장바구니가 비었을 때 쓴다. */
export const ClerkEmptyBasket = ({ className = "" }: { className?: string }) => (
  <svg viewBox="66 66 412 400" role="img" aria-label="빈 장바구니를 든 점원 껄룩이" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="272" cy="456" rx="130" ry="7" fill="#e4e0d8" />
    <path d="M272 222C196 222 164 330 164 410C164 446 184 456 214 456L336 456C368 456 386 444 386 410C386 330 350 222 272 222Z" fill="#141316" />
    <path d="M364 434C412 442 446 424 440 390C436 368 456 360 464 374" stroke="#141316" strokeWidth="28" />
    <path d="M204 262C240 298 304 298 340 262" stroke="#ffd95a" strokeWidth="20" />
    <path d="M204 262C240 298 304 298 340 262" stroke="#9a7410" strokeWidth="8.4" strokeDasharray="2.6 11.4" strokeLinecap="butt" />
    <g className="clerk-peek">
      <g transform="translate(272 196) rotate(-5) scale(1.12)">
        <path d={head} fill="#141316" />
        {[1, -1].map((side) => <path key={side} d={ear} transform={`scale(${side} 1)`} fill="#ff9dba" stroke="#ff9dba" strokeWidth="5" strokeLinejoin="round" />)}
        {[-29, 29].map((x) => <g key={x}><circle cx={x} cy="0" r="22" fill="#4fd35a" /><circle cx={x + 1} cy="8" r="11" fill="#141316" /><circle cx={x + 5} cy="4" r="3.4" fill="#fff" /></g>)}
        <path d="M-45-29L-23-35M45-29L23-35" stroke="#f4f1ea" strokeWidth="4.5" />
        <path d="M-9 41Q0 33 9 41" stroke="#f4f1ea" strokeWidth="5" />
      </g>
    </g>
    <g className="clerk-basket">
      <ellipse cx="272" cy="346" rx="98" ry="21" fill="#7d5a1c" />
      <ellipse cx="272" cy="351" rx="86" ry="14" fill="#5f4312" />
      <path d="M174 346L192 428Q194 438 206 438L338 438Q350 438 352 428L370 346C362 374 182 374 174 346Z" fill="#ffd95a" />
      <path d="M209 368L219 434M241 372L246 436M272 373L272 437M303 372L298 436M335 368L325 434M181 380Q272 406 363 380M187 405Q272 428 357 405" stroke="#d9a72a" strokeWidth="5" />
      <path d="M174 346C182 374 362 374 370 346" stroke="#141316" strokeWidth="6" />
      <path d="M174 346C174 318 370 318 370 346" stroke="#141316" strokeWidth="6" />
      <path d="M174 346L192 428Q194 438 206 438L338 438Q350 438 352 428L370 346" stroke="#141316" strokeWidth="6" />
      {[1, -1].map((side) => <g key={side} transform={`translate(272 0) scale(${side} 1)`}>
        <path d="M76 296C112 304 124 326 104 352" stroke="#38353c" strokeWidth="42" />
        <path d="M76 296C112 304 124 326 104 352" stroke="#141316" strokeWidth="36" />
        <circle cx="100" cy="358" r="23" fill="#141316" stroke="#38353c" strokeWidth="3" />
        <path d="M91 366V374M100 368V377M109 366V374" stroke="#55515a" strokeWidth="3.5" />
      </g>)}
    </g>
    <g className="clerk-dust" stroke="#a8a29a" strokeWidth="4.5"><path d="M414 252C404 238 390 244 396 256C400 264 410 262 414 252C416 236 434 236 432 250C430 262 418 262 414 252M414 252L416 268" fill="#efece6" /><path d="M396 290Q388 300 396 308T392 326" strokeDasharray="1 10" /></g>
  </svg>
);

/** 선물 상자를 안은 껄룩이. 선물 카드의 그림으로 쓴다. */
export const ClerkGift = ({ className = "" }: { className?: string }) => (
  <svg viewBox="80 66 390 400" role="img" aria-label="선물 상자를 든 점원 껄룩이" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="272" cy="456" rx="130" ry="7" fill="#ecd9a0" />
    <path d="M272 222C196 222 164 330 164 410C164 446 184 456 214 456L336 456C368 456 386 444 386 410C386 330 350 222 272 222Z" fill="#141316" />
    <path d="M364 434C412 442 446 424 440 390C436 368 456 360 464 374" stroke="#141316" strokeWidth="28" transform="translate(-10 0)" />
    <g transform="translate(272 192) scale(1.12)"><Head /></g>
    <g className="clerk-basket">
      <rect x="196" y="334" width="152" height="108" rx="8" fill="#fff" stroke="#141316" strokeWidth="6" />
      <path d="M272 334V442" stroke="#e5484d" strokeWidth="24" strokeLinecap="butt" />
      <rect x="184" y="308" width="176" height="36" rx="8" fill="#fff" stroke="#141316" strokeWidth="6" />
      <path d="M272 311V341" stroke="#e5484d" strokeWidth="24" strokeLinecap="butt" />
      <path d="M272 306C250 268 212 276 222 296C230 310 256 308 272 306C294 268 332 276 322 296C314 310 288 308 272 306Z" fill="#e5484d" stroke="#141316" strokeWidth="6" />
      {[1, -1].map((side) => <g key={side} transform={`translate(272 0) scale(${side} 1)`}>
        <path d="M84 312C124 326 126 362 88 384" stroke="#38353c" strokeWidth="42" />
        <path d="M84 312C124 326 126 362 88 384" stroke="#141316" strokeWidth="36" />
        <circle cx="80" cy="388" r="23" fill="#141316" stroke="#38353c" strokeWidth="3" />
        <path d="M62 381H70M60 390H69M62 399H70" stroke="#55515a" strokeWidth="3.5" />
      </g>)}
    </g>
  </svg>
);
