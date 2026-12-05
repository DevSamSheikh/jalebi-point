"use client";

import { useEffect, useMemo, useState } from "react";

import { OrdersClient } from "@/app/(app)/orders/orders-client";
import { LocalLoading } from "@/components/local-loading";
import { useOnlineStatus } from "@/components/offline-banner";
import { useShopSettings } from "@/components/shop-settings-provider";
import {
  useLocalOrderCount,
  useLocalOrdersInRange,
} from "@/lib/db/hooks";
import { businessDateKey, recentStartKey } from "@/lib/db/dates";
import { fetchRemoteOrdersInRange } from "@/lib/orders/fetch-range";
import type { LocalOrders } from "@/lib/orders/local";
import { sortOrders } from "@/lib/orders/sort";
import type { OrderItem } from "@/lib/supabase/database.types";

export type OrdersDateRange = { from: string; to: string };

export function OrdersScreen() {
  const { dayCutoffTime } = useShopSettings();
  const isOnline = useOnlineStatus();
  const todayKey = useMemo(
    () => businessDateKey(new Date(), dayCutoffTime),
    [dayCutoffTime],
  );
  const [range, setRange] = useState<OrdersDateRange>(() => ({
    from: todayKey,
    to: todayKey,
  }));

  const local = useLocalOrdersInRange(range.from, range.to);
  const orderCount = useLocalOrderCount();

  // Days older than the ~60 day cache are fetched from Supabase, in pages,
  // but only while online.
  const cacheStartKey = recentStartKey();
  const needsRemote = isOnline && range.from < cacheStartKey;
  const rangeKey = `${range.from}|${range.to}`;
  const [remoteResult, setRemoteResult] = useState<{
    key: string;
    data: LocalOrders;
  } | null>(null);
  const [remoteFailedKey, setRemoteFailedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!needsRemote) {
      return;
    }

    const key = rangeKey;
    let active = true;

    fetchRemoteOrdersInRange(range.from, range.to)
      .then((result) => {
        if (active) {
          setRemoteResult({ key, data: result });
        }
      })
      .catch(() => {
        if (active) {
          setRemoteFailedKey(key);
        }
      });

    return () => {
      active = false;
    };
  }, [needsRemote, range.from, range.to, rangeKey]);

  // Results are tagged with the range they belong to, so a slow fetch for
  // an old range can never leak into the currently selected one.
  const remote =
    needsRemote && remoteResult?.key === rangeKey ? remoteResult.data : null;
  const remoteLoading =
    needsRemote &&
    remoteResult?.key !== rangeKey &&
    remoteFailedKey !== rangeKey;
  const remoteError = needsRemote && remoteFailedKey === rangeKey;

  const data = useMemo(() => {
    if (!local) {
      return undefined;
    }

    const orders = [...local.orders];
    const itemsByOrderId: Record<string, OrderItem[]> = {
      ...local.itemsByOrderId,
    };
    const seen = new Set(orders.map((order) => order.id));

    if (remote) {
      for (const order of remote.orders) {
        if (!seen.has(order.id)) {
          seen.add(order.id);
          orders.push(order);
        }
      }

      for (const [orderId, remoteItems] of Object.entries(
        remote.itemsByOrderId,
      )) {
        const existing = itemsByOrderId[orderId] ?? [];
        const existingIds = new Set(existing.map((item) => item.id));
        itemsByOrderId[orderId] = [
          ...existing,
          ...remoteItems.filter((item) => !existingIds.has(item.id)),
        ];
      }
    }

    return {
      orders: sortOrders(orders),
      itemsByOrderId,
    };
  }, [local, remote]);

  if (!data) {
    return <LocalLoading />;
  }

  return (
    <OrdersClient
      orders={data.orders}
      itemsByOrderId={data.itemsByOrderId}
      loadError={null}
      dateRange={range}
      todayKey={todayKey}
      cacheStartKey={cacheStartKey}
      isOnline={isOnline}
      remoteLoading={remoteLoading}
      remoteError={remoteError}
      onDateRangeChange={setRange}
      hasAnyOrders={orderCount > 0}
    />
  );
}
