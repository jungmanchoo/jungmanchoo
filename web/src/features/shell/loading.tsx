"use client";
import { Button } from "./ui";
import { ApiError } from "@/api/client";

const box = "animate-pulse bg-stone-100 motion-reduce:animate-none";

/** 옷이 오기 전에 같은 크기로 자리를 잡아 둔다. */
export const ProductsLoading = ({ count = 4, className = "grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-5" }: { count?: number; className?: string }) => (
  <div role="status" aria-label="옷을 불러오는 중" className={className}>
    {Array.from({ length: count }, (_, index) => <div key={index}><span className={`block aspect-[4/5] rounded-xl ${box}`} /><span className={`mt-3 block h-4 w-1/3 rounded ${box}`} /><span className={`mt-2 block h-5 w-3/4 rounded ${box}`} /><span className={`mt-2 block h-6 w-1/2 rounded ${box}`} /></div>)}
  </div>
);
export const BoxLoading = ({ className = "h-64" }: { className?: string }) => <div role="status" aria-label="불러오는 중" className={`rounded-2xl ${box} ${className}`} />;

/** 무엇을 못 했는지 말하고, 그 자리에서 다시 할 수 있게 한다. */
export const LoadFailed = ({ what, error, onRetry }: { what: string; error: unknown; onRetry: () => void }) => (
  <div role="alert" className="rounded-2xl border-2 border-dashed border-stone-300 px-6 py-12 text-center">
    <p className="text-xl font-bold">{what} 불러오지 못했어요</p>
    <p className="mt-2 text-stone-600">{error instanceof ApiError ? error.message : "잠시 뒤에 다시 해 주세요."}</p>
    <Button className="mt-5" onClick={onRetry}>다시 불러오기</Button>
  </div>
);
