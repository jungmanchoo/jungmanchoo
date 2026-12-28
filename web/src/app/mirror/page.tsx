import { MirrorPage } from "@/features/today/mirror-page";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { product } = await searchParams;
  return <MirrorPage productId={typeof product === "string" ? product : null} />;
}
