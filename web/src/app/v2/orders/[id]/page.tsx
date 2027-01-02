import { OrderDonePage } from "@/features/v2/order-done-page";

export default async function Page({ params }: PageProps<"/v2/orders/[id]">) {
  return <OrderDonePage id={(await params).id} />;
}
