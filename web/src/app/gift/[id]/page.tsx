import { GiftPage } from "@/features/gift/gift-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <GiftPage id={(await params).id} />;
}
