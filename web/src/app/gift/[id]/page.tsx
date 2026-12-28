import { redirect } from "next/navigation";
import { GiftPage } from "@/features/gift/gift-page";
import { shows } from "@/features/shell/unready";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!shows.gift) redirect("/");
  return <GiftPage id={(await params).id} />;
}
