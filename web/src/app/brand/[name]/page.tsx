import { BrandPage } from "@/features/find/brand-page";

export default async function Page({ params }: { params: Promise<{ name: string }> }) {
  return <BrandPage name={decodeURIComponent((await params).name)} />;
}
