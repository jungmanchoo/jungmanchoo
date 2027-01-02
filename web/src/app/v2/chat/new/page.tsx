import { NewChat } from "@/features/v2/chat-page";
import { Talk } from "@/features/v2/chat-talk";

export default async function Page({ searchParams }: PageProps<"/v2/chat/new">) {
  const { q } = await searchParams;
  const text = typeof q === "string" ? q.trim() : "";
  return text ? <Talk key={text} first={text} /> : <NewChat />;
}
