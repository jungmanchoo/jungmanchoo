import { FittingPage } from "@/features/fit/fitting-page";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { body, garment, size, camera, start, under, underSize, mend, mendw, color } = await searchParams;
  const text = (value: typeof body) => (typeof value === "string" ? value : "");
  return <FittingPage productId={(await params).id} bodyId={text(body)} garmentId={text(garment)} size={text(size)} camera={camera === "top" || camera === "bottom" ? camera : null} start={start === "follow" || start === "wear" ? start : null} under={under ? { garment: text(under), size: text(underSize) } : null} mend={mend ? { text: text(mend), isTop: mendw === "top" } : null} color={text(color)} />;
}
