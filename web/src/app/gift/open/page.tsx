import { redirect } from "next/navigation";
import { GiftOpenPage } from "@/features/gift/gift-page";
import { shows } from "@/features/shell/unready";

export default function Page() {
  if (!shows.gift) redirect("/");
  return <GiftOpenPage />;
}
