import { redirect } from "next/navigation";
import { AlertsPage } from "@/features/me/alerts-page";
import { shows } from "@/features/shell/unready";

export default function Page() {
  if (!shows.alerts) redirect("/");
  return <AlertsPage />;
}
