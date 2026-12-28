import { redirect } from "next/navigation";
import { TodayPage } from "@/features/today/today-page";
import { shows } from "@/features/shell/unready";

export default function Page() {
  if (!shows.today) redirect("/");
  return <TodayPage />;
}
