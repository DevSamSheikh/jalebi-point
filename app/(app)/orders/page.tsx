import type { Metadata } from "next";

import { OrdersScreen } from "@/app/(app)/orders/orders-screen";

export const metadata: Metadata = {
  title: "Orders",
};

export default function OrdersPage() {
  return <OrdersScreen />;
}
