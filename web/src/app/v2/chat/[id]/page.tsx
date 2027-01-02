import { notFound } from "next/navigation";
import { Talk } from "@/features/v2/chat-talk";
import { chatOf, productOf } from "@/features/v2/sample-chat";

export default async function Page({ params, searchParams }: PageProps<"/v2/chat/[id]">) {
  const { id } = await params;
  const { pick } = await searchParams;
  const chat = chatOf(id);
  if (!chat) notFound();
  const openFirst = typeof pick === "string" && productOf(pick) ? pick : undefined;
  return <Talk key={`${id} ${openFirst}`} first={chat.text} openFirst={openFirst} />;
}
