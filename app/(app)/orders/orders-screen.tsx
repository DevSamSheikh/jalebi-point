"use client";

import { OrdersClient } from "@/app/(app)/orders/orders-client";
import { LocalLoading } from "@/components/local-loading";
import { useLocalOrders } from "@/lib/db/hooks";

export function OrdersScreen() {
  const data = useLocalOrders();

  if (!data) {
    return <LocalLoading />;
  }

  return (
    <OrdersClient
      orders={data.orders}
      itemsByOrderId={data.itemsByOrderId}
      loadError={null}
    />
  );
}
