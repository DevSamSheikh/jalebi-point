"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  PackageOpen,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { OrderCard } from "@/components/orders/order-card";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import {
  formatTokenNumber,
  useShopSettings,
} from "@/components/shop-settings-provider";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TranslationKey } from "@/lib/i18n";
import { syncNow } from "@/lib/db/sync";
import { usePendingSyncOrderIds } from "@/lib/db/hooks";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { setLocalOrderStatus } from "@/lib/orders/local";
import { businessDateKey } from "@/lib/db/dates";
import {
  formatMoney,
  formatOrderDateTime,
  formatQuantity,
} from "@/lib/orders/format";
import type { Order, OrderItem } from "@/lib/supabase/database.types";

type OrdersClientProps = {
  orders: Order[];
  itemsByOrderId: Record<string, OrderItem[]>;
  loadError: string | null;
};

type OrderFilter = "today" | "pending" | "served" | "cancelled";

const filters: { id: OrderFilter; labelKey: TranslationKey }[] = [
  { id: "today", labelKey: "orders.filterToday" },
  { id: "pending", labelKey: "orders.filterPending" },
  { id: "served", labelKey: "orders.filterServed" },
  { id: "cancelled", labelKey: "orders.filterCancelled" },
];

const emptyCopy: Record<
  OrderFilter,
  { titleKey: TranslationKey; hintKey: TranslationKey }
> = {
  today: {
    titleKey: "orders.emptyTodayTitle",
    hintKey: "orders.emptyTodayHint",
  },
  pending: {
    titleKey: "orders.emptyPendingTitle",
    hintKey: "orders.emptyPendingHint",
  },
  served: {
    titleKey: "orders.emptyServedTitle",
    hintKey: "orders.emptyServedHint",
  },
  cancelled: {
    titleKey: "orders.emptyCancelledTitle",
    hintKey: "orders.emptyCancelledHint",
  },
};

export function OrdersClient({
  orders,
  itemsByOrderId,
  loadError,
}: OrdersClientProps) {
  const { t } = useTranslation();
  const { currencySymbol, shopName, tokenPrefix, dayCutoffTime } =
    useShopSettings();
  const [filter, setFilter] = useState<OrderFilter>("today");
  const [query, setQuery] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const pendingSyncOrderIds = usePendingSyncOrderIds();

  const pendingOrderIdSet = useMemo(
    () => new Set(pendingSyncOrderIds),
    [pendingSyncOrderIds],
  );

  const visibleOrders = useMemo(() => {
    const search = query.trim().toLowerCase();
    // Read the business date inside the memo so an always-open PWA rolls
    // over to the new day on the next data refresh instead of pinning it.
    const todayKey = businessDateKey(new Date(), dayCutoffTime);

    return orders.filter((order) => {
      const matchesFilter =
        filter === "today"
          ? order.order_date === todayKey
          : order.status === filter;

      if (!matchesFilter) {
        return false;
      }

      if (!search) {
        return true;
      }

      if (
        String(order.token_number) === search ||
        `#${order.token_number}` === search ||
        formatTokenNumber(
          tokenPrefix,
          order.token_number,
          order.device_code,
        ).toLowerCase() === search
      ) {
        return true;
      }

      return (itemsByOrderId[order.id] ?? []).some((item) =>
        item.product_name.toLowerCase().includes(search),
      );
    });
  }, [orders, itemsByOrderId, filter, query, tokenPrefix, dayCutoffTime]);

  const selectedOrder = orders.find((order) => order.id === selectedOrderId);
  const selectedItems = selectedOrderId ? itemsByOrderId[selectedOrderId] ?? [] : [];

  useEffect(() => {
    if (!successMessage) {
      return;
    }

    const timer = window.setTimeout(() => setSuccessMessage(null), 4000);

    return () => window.clearTimeout(timer);
  }, [successMessage]);

  function handleCloseDetail() {
    setSelectedOrderId(null);
  }

  async function handleMarkServed(order: Order) {
    if (updatingId !== null) {
      return;
    }

    setUpdatingId(order.id);
    setActionError(null);

    const result = await setLocalOrderStatus(order.id, "served");

    setUpdatingId(null);

    if (result.ok) {
      void syncNow();
      setSuccessMessage(result.message);
    } else {
      setActionError(result.message);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget || isCancelling) {
      return;
    }

    setIsCancelling(true);
    setCancelError(null);

    const result = await setLocalOrderStatus(cancelTarget.id, "cancelled");

    setIsCancelling(false);

    if (result.ok) {
      void syncNow();
      setCancelTarget(null);
      setActionError(null);
      setSuccessMessage(result.message);
    } else {
      setCancelError(result.message);
    }
  }

  if (loadError) {
    return (
      <article className="mx-auto w-full max-w-7xl">
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-8 text-center sm:px-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-lg bg-red-100 text-red-700">
            <AlertCircle className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-stone-900">
            {t("orders.loadError")}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">
            {translateServerMessage(loadError, t)}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => window.location.reload()}
            className="mt-5 h-11 gap-2 rounded-lg border-red-200 bg-white text-sm font-bold text-red-700 hover:bg-red-50"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {t("products.tryAgain")}
          </Button>
        </div>
      </article>
    );
  }

  if (orders.length === 0) {
    return (
      <article className="mx-auto w-full max-w-7xl">
        <header className="mb-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            <span className="size-1.5 rounded-full bg-orange-500" />
            {t("orders.badge")}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
            {t("orders.title")}
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
            {t("orders.subtitle")}
          </p>
        </header>

        <div className="rounded-xl border-2 border-dashed border-orange-200 bg-white/70 px-4 py-10 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-xl bg-orange-100 text-orange-700 ring-1 ring-orange-200">
            <PackageOpen className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-5 text-xl font-extrabold tracking-tight text-stone-900">
            {t("orders.emptyTitle")}
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-stone-500">
            {t("orders.emptyHint")}
          </p>
        </div>
      </article>
    );
  }

  if (selectedOrder && selectedItems.length > 0) {
    return (
      <article className="mx-auto w-full max-w-md">
        <div className="rounded-xl border-2 border-stone-200 bg-white p-4 shadow-[0_24px_60px_-34px_rgba(0,0,0,0.15)] sm:p-6">
          <header className="mb-6">
            <Button
              type="button"
              variant="ghost"
              onClick={handleCloseDetail}
              className="mb-4 h-11 gap-1.5 rounded-lg px-2 text-sm font-bold text-stone-500 hover:text-stone-900"
            >
              <ChevronLeft
                className="size-4 rtl:-scale-x-100"
                aria-hidden="true"
              />
              {t("order.backToAll")}
            </Button>

            <div className="space-y-4 border-b border-stone-200 pb-6">
              <div className="text-center">
                <p className="text-[11px] font-bold tracking-[0.18em] text-orange-700 uppercase">
                  {shopName}
                </p>
                <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-stone-900">
                  {t("order.receipt")}
                </h1>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-stone-600">
                  {t("order.receiptId")}
                </span>
                <span className="font-bold text-stone-900">
                  {formatTokenNumber(
                    tokenPrefix,
                    selectedOrder.token_number,
                    selectedOrder.device_code,
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-stone-600">
                  {t("order.date")}
                </span>
                <span className="font-semibold text-stone-900">
                  {formatOrderDateTime(selectedOrder.created_at)}
                </span>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-stone-600">
                  {t("order.statusLabel")}
                </span>
                <OrderStatusBadge status={selectedOrder.status} />
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-stone-600">
                  {t("order.orderType")}
                </span>
                <span className="font-semibold text-stone-900">
                  {selectedOrder.order_type === "dine-in" ? t("order.dineIn") : t("order.takeaway")}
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
                    <bdi>{item.product_name}</bdi>
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-stone-500">
                    <bdi>
                      {formatQuantity(item.quantity, item.price_type)}
                    </bdi>
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-stone-400">
                    {t("order.each", {
                      amount: formatMoney(item.unit_price, currencySymbol),
                    })}
                  </p>
                </div>
                <div className="ms-3 text-end">
                  <p className="text-base font-bold text-stone-900">
                    {formatMoney(item.line_total, currencySymbol)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t-2 border-dashed border-stone-200 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-stone-600">
                {t("order.subtotal")}
              </span>
              <span className="text-base font-bold text-stone-900">
                {formatMoney(selectedOrder.total_amount, currencySymbol)}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-50 px-4 py-3">
              <span className="text-sm font-bold text-stone-800">
                {t("order.total")}
              </span>
              <span className="text-xl font-extrabold text-stone-900">
                {formatMoney(selectedOrder.total_amount, currencySymbol)}
              </span>
            </div>
          </div>

          <div className="mt-6 text-center">
            <p className="text-sm font-semibold text-stone-500">
              {t("order.thanksShort")}
            </p>
            <p className="mt-4 border-t border-dashed border-stone-200 pt-4 text-[10px] font-semibold tracking-wide text-stone-400">
              Created by Hassam Sheikh - 03156763080
            </p>
          </div>
        </div>
      </article>
    );
  }

  const empty = emptyCopy[filter];

  return (
    <article className="mx-auto w-full max-w-7xl">
      <header className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
          <span className="size-1.5 rounded-full bg-orange-500" />
          {t("orders.badge")}
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
          {t("orders.title")}
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
          {t("orders.subtitle")}
        </p>
      </header>

      <div className="mt-4 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 inset-s-3.5 size-4 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("orders.searchPlaceholder")}
            aria-label={t("orders.searchAria")}
            className="h-11 rounded-lg border-stone-200 bg-white pe-10 ps-10 text-sm shadow-sm placeholder:text-stone-400 focus-visible:border-orange-400 focus-visible:ring-orange-500/20"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t("orders.clearSearch")}
              className="absolute top-1/2 inset-e-0.5 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div
          role="group"
          aria-label={t("orders.filterAria")}
          className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scrollbar-none sm:flex-none [&::-webkit-scrollbar]:hidden"
        >
          {filters.map(({ id, labelKey }) => {
            const isActive = filter === id;

            return (
              <button
                key={id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setFilter(id)}
                className={`h-11 shrink-0 rounded-lg border px-3 text-[13px] font-bold transition-colors ${
                  isActive
                    ? "border-orange-600 bg-orange-600 text-white shadow-lg shadow-orange-600/20"
                    : "border-stone-200 bg-white text-stone-600 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"
                }`}
              >
                {t(labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-4 text-sm font-semibold text-stone-600">
        {t(
          visibleOrders.length === 1 ? "orders.countOne" : "orders.countMany",
          { count: visibleOrders.length },
        )}
      </p>

      <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visibleOrders.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            items={itemsByOrderId[order.id] ?? []}
            isUpdating={updatingId === order.id}
            actionsDisabled={updatingId !== null || isCancelling}
            notSynced={pendingOrderIdSet.has(order.id)}
            onOpenReceipt={(selected) => setSelectedOrderId(selected.id)}
            onMarkServed={handleMarkServed}
            onCancel={(selected) => {
              setCancelError(null);
              setCancelTarget(selected);
            }}
          />
        ))}

        {visibleOrders.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-stone-200 bg-white/70 px-4 py-10 text-center sm:col-span-2 xl:col-span-3">
            <span className="mx-auto flex size-12 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
              <Search className="size-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-stone-900">
              {query.trim() ? t("orders.noMatch") : t(empty.titleKey)}
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-stone-500">
              {query.trim() ? t("orders.noMatchHint") : t(empty.hintKey)}
            </p>
            {query.trim() ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setQuery("")}
                className="mt-5 h-11 gap-2 rounded-lg border-orange-200 bg-white text-sm font-bold text-orange-700 hover:bg-orange-50"
              >
                <X className="size-4" aria-hidden="true" />
                {t("orders.clearSearch")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="pointer-events-none fixed inset-x-4 bottom-32 z-40 flex flex-col items-center gap-2 sm:inset-x-auto sm:inset-e-6 sm:bottom-28 sm:items-end">
        {successMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="flex w-full max-w-md items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 font-semibold text-emerald-800 shadow-[0_18px_50px_-20px_rgba(6,78,59,0.45)]"
          >
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span>{translateServerMessage(successMessage, t)}</span>
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            aria-live="polite"
            className="flex w-full max-w-md items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800 shadow-[0_18px_50px_-20px_rgba(127,29,29,0.45)]"
          >
            <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span>{translateServerMessage(actionError, t)}</span>
          </div>
        ) : null}
      </div>

      <AlertDialog
        open={cancelTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isCancelling) {
            setCancelTarget(null);
            setCancelError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 className="size-5" aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {t("order.cancelTokenTitle", {
                token: cancelTarget
                  ? formatTokenNumber(
                      tokenPrefix,
                      cancelTarget.token_number,
                      cancelTarget.device_code,
                    )
                  : "",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("order.cancelTokenBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {cancelError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
            >
              {translateServerMessage(cancelError, t)}
            </p>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isCancelling}
              className="h-11 w-full rounded-lg border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              {t("order.keepOrder")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isCancelling}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmCancel();
              }}
              className="h-11 w-full gap-2 rounded-lg text-sm font-bold sm:w-auto"
            >
              {isCancelling ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <X className="size-4" aria-hidden="true" />
              )}
              {isCancelling
                ? t("order.cancelling")
                : t("order.cancelOrder")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
