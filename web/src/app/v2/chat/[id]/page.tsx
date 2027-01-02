import { notFound } from "next/navigation";
import { Talk } from "@/features/v2/chat-talk";
import { chatOf } from "@/features/v2/sample-chat";

export default async function Page({ params }: PageProps<"/v2/chat/[id]">) {
  const { id } = await params;
  const chat = chatOf(id);
  if (!chat) notFound();
  return <Talk key={id} chat={id} first={chat.text} />;
}
