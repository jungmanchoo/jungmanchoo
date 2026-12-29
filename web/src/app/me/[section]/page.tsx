import { redirect } from "next/navigation";
import { MePage } from "@/features/me/me-page";
import { shows } from "@/features/shell/unready";

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if ((section === "gifts" && !shows.gift) || (section === "questions" && !shows.askSeller) || (section === "friends" && !shows.friends)) redirect("/");
  return <MePage section={section} />;
}
