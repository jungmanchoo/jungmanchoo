import { FittingPage } from "@/features/fit/fitting-page";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { body, garment, size, camera } = await searchParams;
  const text = (value: typeof body) => (typeof value === "string" ? value : "");
  return <FittingPage productId={(await params).id} bodyId={text(body)} garmentId={text(garment)} size={text(size)} camera={camera === "top" || camera === "bottom" ? camera : null} />;
}
