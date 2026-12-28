import { redirect } from "next/navigation";
import { PhotoPage } from "@/features/find/photo-page";
import { shows } from "@/features/shell/unready";

export default function Page() {
  if (!shows.photoSearch) redirect("/");
  return <PhotoPage />;
}
