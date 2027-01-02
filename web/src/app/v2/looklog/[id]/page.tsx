import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LooklogPostPage } from "@/features/v2/looklog-post-page";
import { posts } from "@/features/v2/sample-looklog";

export default async function Page({ params }: PageProps<"/v2/looklog/[id]">) {
  const { id } = await params;
  // me는 이 탭에서 올린 내 룩이라 서버가 있는지 알 수 없다.
  if (id !== "me" && !posts.some((post) => post.id === id)) notFound();
  return <Suspense><LooklogPostPage key={id} id={id} /></Suspense>;
}
