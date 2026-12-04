import type { OrderStatus } from "@/lib/supabase/database.types";

const statusStyles: Record<OrderStatus, { label: string; className: string }> = {
  pending: {
    label: "Pending",
    className: "bg-amber-100 text-amber-800",
  },
  served: {
    label: "Served",
    className: "bg-emerald-100 text-emerald-700",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-red-100 text-red-700",
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const config = statusStyles[status];

  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.12em] uppercase ${config.className}`}
    >
      {config.label}
    </span>
  );
}
