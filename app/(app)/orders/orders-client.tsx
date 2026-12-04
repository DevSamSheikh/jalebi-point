"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  PackageOpen,
  RefreshCw,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatMoney, formatOrderDateTime, formatQuantity } from "@/lib/orders/format";
import type { Order, OrderItem } from "@/lib/supabase/database.types";

type OrdersClientProps = {
  orders: Order[];
  itemsByOrderId: Record<number, OrderItem[]>;
  loadError: string | null;
};

type OrderStatus = "pending" | "served" | "cancelled";

const statusConfig: Record<
  OrderStatus,
  { label: string; bgColor: string; textColor: string; icon: typeof Clock }
> = {
  pending: {
    label: "Pending",
    bgColor: "bg-orange-100",
    textColor: "text-orange-700",
    icon: Clock,
  },
  served: {
    label: "Served",
    bgColor: "bg-emerald-100",
    textColor: "text-emerald-700",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Cancelled",
    bgColor: "bg-red-100",
    textColor: "text-red-700",
    icon: X,
  },
};

export function OrdersClient({
  orders,
  itemsByOrderId,
  loadError,
}: OrdersClientProps) {
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);

  const selectedOrder = orders.find((order) => order.id === selectedOrderId);
  const selectedItems = selectedOrderId ? itemsByOrderId[selectedOrderId] ?? [] : [];

  function handleCloseDetail() {
    setSelectedOrderId(null);
  }

  if (loadError) {
    return (
      <article className="mx-auto w-full max-w-4xl">
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-8 text-center sm:px-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-red-100 text-red-700">
            <AlertCircle className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-stone-900">
            Orders could not load
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">
            {loadError}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => window.location.reload()}
            className="mt-5 h-11 gap-2 rounded-xl border-red-200 bg-white text-sm font-bold text-red-700 hover:bg-red-50"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      </article>
    );
  }

  if (orders.length === 0) {
    return (
      <article className="mx-auto w-full max-w-4xl">
        <header className="mb-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            <span className="size-1.5 rounded-full bg-orange-500" />
            Orders
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
            Orders
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
            Track every order from the counter to pickup without losing the
            details.
          </p>
        </header>

        <div className="rounded-2xl border-2 border-dashed border-orange-200 bg-white/70 px-6 py-14 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 ring-1 ring-orange-200">
            <PackageOpen className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-5 text-xl font-extrabold tracking-tight text-stone-900">
            No orders yet
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-stone-500">
            Generate your first token from the Generate Token tab, and it will
            appear here.
          </p>
        </div>
      </article>
    );
  }

  if (selectedOrder && selectedItems.length > 0) {
    const status = selectedOrder.status as OrderStatus;
    const config = statusConfig[status];
    const StatusIcon = config.icon;

    return (
      <article className="mx-auto w-full max-w-md">
        <div className="rounded-3xl border-2 border-stone-200 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(0,0,0,0.15)] sm:p-8">
          <header className="mb-6">
            <Button
              type="button"
              variant="ghost"
              onClick={handleCloseDetail}
              className="mb-4 h-8 gap-1 text-xs font-bold text-stone-500 hover:text-stone-900"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Back to all orders
            </Button>

            <div className="space-y-4 border-b border-stone-200 pb-6">
              <div className="text-center">
                <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">
                  Receipt
                </h1>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-stone-600">Receipt ID</span>
                <span className="font-bold text-stone-900">T-{selectedOrder.token_number}</span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-stone-600">Date</span>
                <span className="font-semibold text-stone-900">
                  {formatOrderDateTime(selectedOrder.created_at)}
                </span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-stone-600">Status</span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold tracking-[0.12em] uppercase ${config.bgColor} ${config.textColor}`}
                >
                  <StatusIcon className="size-3" aria-hidden="true" />
                  {config.label}
                </span>
              </div>
            </div>
          </header>

          <div className="space-y-3 pb-6">
            {selectedItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between border-b border-stone-100 pb-3 last:border-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-stone-900">
                    {item.product_name}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-stone-500">
                    {formatQuantity(item.quantity, item.price_type)}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-stone-400">
                    {formatMoney(item.unit_price)} each
                  </p>
                </div>
                <div className="ml-3 text-right">
                  <p className="text-base font-bold text-stone-900">
                    {formatMoney(item.line_total)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t-2 border-dashed border-stone-200 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-stone-600">Subtotal</span>
              <span className="text-base font-bold text-stone-900">
                {formatMoney(selectedOrder.total_amount)}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-50 px-4 py-3">
              <span className="text-sm font-bold text-stone-800">Total</span>
              <span className="text-xl font-extrabold text-stone-900">
                {formatMoney(selectedOrder.total_amount)}
              </span>
            </div>
          </div>

          <div className="mt-6 text-center">
            <p className="text-sm font-semibold text-stone-500">
              Thanks for visiting! See you again soon!
            </p>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="mx-auto w-full max-w-6xl">
      <header className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
          <span className="size-1.5 rounded-full bg-orange-500" />
          Orders
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
          Orders
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
          Track every order from the counter to pickup without losing the
          details.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {orders.map((order) => {
          const status = order.status as OrderStatus;
          const config = statusConfig[status];
          const StatusIcon = config.icon;
          const items = itemsByOrderId[order.id] ?? [];

          return (
            <button
              key={order.id}
              type="button"
              onClick={() => setSelectedOrderId(order.id)}
              className="w-full rounded-2xl border border-orange-100 bg-white p-4 text-left shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] transition-colors hover:border-orange-300 hover:bg-orange-50/60 focus-visible:ring-2 focus-visible:ring-orange-500/50 focus-visible:outline-none active:translate-y-px"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-extrabold text-stone-900">
                    T-{order.token_number}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] uppercase ${config.bgColor} ${config.textColor}`}
                  >
                    <StatusIcon className="size-3" aria-hidden="true" />
                    {config.label}
                  </span>
                </div>
                <span className="text-sm font-bold text-orange-700">
                  {formatMoney(order.total_amount)}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-stone-500">
                <span>{formatOrderDateTime(order.created_at)}</span>
                <span aria-hidden="true">•</span>
                <span>{items.length} {items.length === 1 ? "item" : "items"}</span>
              </div>
            </button>
          );
        })}
      </div>
    </article>
  );
}
