import { OrderDonePage } from "@/features/checkout/order-done-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <OrderDonePage id={(await params).id} />;
}
