import { MePage } from "@/features/me/me-page";

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  return <MePage section={(await params).section} />;
}
