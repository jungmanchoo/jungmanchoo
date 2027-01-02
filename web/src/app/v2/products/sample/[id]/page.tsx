import { notFound } from "next/navigation";
import { hasProduct } from "@/features/v2/sample-chat";
import { SampleProductPage } from "@/features/v2/sample-product-page";

/** 임시: 예시 옷의 상품 상세. 추천을 서버의 상품으로 바꾸면 지운다. */
export default async function Page({ params }: PageProps<"/v2/products/sample/[id]">) {
  const { id } = await params;
  if (!hasProduct(id)) notFound();
  return <SampleProductPage key={id} id={id} />;
}
