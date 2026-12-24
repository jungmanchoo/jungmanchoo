import type { Outfit } from "@/features/shell/life-store";
import { itemsOf } from "@/features/shell/parts";
import type { Body } from "./body";
import { Mannequin } from "./mannequin";

/** 카메라에 비친 내 몸 위에 옷을 얹은 모습. 실시간 AR 컴포넌트가 오면 이 안만 바뀐다. */
export function ArView({ body, outfit, label, className = "", moving = false }: { body: Body; outfit: Outfit; label: string; className?: string; moving?: boolean }) {
  return (
    <span className={`relative block w-full overflow-hidden ${className}`}>
      <svg aria-hidden viewBox="0 0 300 400" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id="ar-wall" x2="1" y2="0.3"><stop stopColor="#d9cfc0" /><stop offset="0.6" stopColor="#c9bdab" /><stop offset="1" stopColor="#a99c89" /></linearGradient>
          <linearGradient id="ar-floor" x2="0" y2="1"><stop stopColor="#8f6f50" /><stop offset="1" stopColor="#b08a63" /></linearGradient>
          <linearGradient id="ar-light" x2="1" y2="1"><stop stopColor="#fff" stopOpacity="0.55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        </defs>
        <path d="M-300 0H600V330H-300Z" fill="url(#ar-wall)" />
        <path d="M-300 330H600V460H-300Z" fill="url(#ar-floor)" /><path d="M-300 324H600V332H-300Z" fill="#efe7da" />
        <g stroke="#6f5338" strokeOpacity="0.35"><path d="M-300 352H600M-300 378H600M40 332L-20 400M150 332V400M260 332L320 400" /></g>
        <rect x="18" y="40" width="62" height="120" rx="3" fill="#dfeaf0" stroke="#f6f1e8" strokeWidth="6" /><path d="M49 40V160M18 100H80" stroke="#f6f1e8" strokeWidth="4" />
        <path d="M18 160L80 160L190 330H70Z" fill="url(#ar-light)" opacity="0.5" />
        <rect x="226" y="70" width="46" height="58" fill="#f4efe6" stroke="#5b4633" strokeWidth="4" /><path d="M234 118L246 96L254 108L262 90V118Z" fill="#8fa38a" />
        <path d="M250 340C236 300 232 270 244 236M252 340C262 300 276 280 280 250M251 340C252 300 254 262 262 226" fill="none" stroke="#55704f" strokeWidth="6" strokeLinecap="round" /><path d="M234 330H272L266 368H240Z" fill="#c9744f" />
      </svg>
      <Mannequin body={body} items={itemsOf(outfit)} person label={label} className={`relative mx-auto size-full py-2 ${moving ? "turning" : ""}`} />
      <span aria-hidden className="ar-frame absolute inset-2.5" />
    </span>
  );
}
