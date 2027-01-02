import { ProductPage } from "@/features/v2/product-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ProductPage id={(await params).id} />;
}
