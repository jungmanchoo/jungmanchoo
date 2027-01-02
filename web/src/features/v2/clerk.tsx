/** 동그라미 속 껄룩이 얼굴. 크기는 className으로 정한다. */
export const Clerk = ({ className }: { className: string }) => (
  <span aria-hidden className={`relative block shrink-0 overflow-hidden rounded-full bg-sun ${className}`}><img src="/v2/photos/clerk.webp" alt="" className="absolute left-[-66%] top-[-7%] w-[248%] max-w-none" /></span>
);
