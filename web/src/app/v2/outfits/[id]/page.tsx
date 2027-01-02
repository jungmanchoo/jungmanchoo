import { notFound } from "next/navigation";
import { OutfitPage } from "@/features/v2/outfit-page";
import { outfitOf } from "@/features/v2/sample-outfits";

/** 새 디자인의 코디. 명세는 docs/specs/web-v2.md의 "코디" */
export default async function Page({ params }: PageProps<"/v2/outfits/[id]">) {
  const { id } = await params;
  if (!outfitOf(id)) notFound();
  return <OutfitPage key={id} id={id} />;
}
