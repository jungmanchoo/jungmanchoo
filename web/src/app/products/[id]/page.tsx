import { ProductPage } from "@/features/product/product-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ProductPage id={(await params).id} />;
}
