import { ListPage } from "@/features/catalog/list-page";

export default async function Page({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return <ListPage key={name} name={name} />;
}
