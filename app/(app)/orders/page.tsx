import type { Metadata } from "next";

import { OrdersClient } from "@/app/(app)/orders/orders-client";
import { getOrdersWithItems } from "@/lib/orders/fetch";

export const metadata: Metadata = {
  title: "Orders",
};


export default async function OrdersPage() {
  const { orders, itemsByOrderId, loadError } = await getOrdersWithItems();

  return (
    <OrdersClient
      orders={orders}
      itemsByOrderId={itemsByOrderId}
      loadError={loadError}
    />
  );
}
