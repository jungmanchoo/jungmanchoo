import { PostPage } from "@/features/community/community-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PostPage id={(await params).id} />;
}
