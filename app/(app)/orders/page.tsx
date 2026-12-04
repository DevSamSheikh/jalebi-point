import type { Metadata } from "next";

import { OrdersClient } from "@/app/(app)/orders/orders-client";
import { getOrdersWithItems } from "@/lib/orders/fetch";

export const metadata: Metadata = {
  title: "Orders",
};

export const instant = false;

export default async function OrdersPage() {
  const { orders, itemsByOrderId } = await getOrdersWithItems();

  const loadError = null;

  return (
    <OrdersClient
      orders={orders}
      itemsByOrderId={itemsByOrderId}
      loadError={loadError}
    />
  );
}
