"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Loader2,
  Lock,
  PackageOpen,
  Printer,
  ReceiptText,
  RefreshCw,
  TrendingDown,
  Wallet,
  XCircle,
} from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { useLocalDataStatus } from "@/components/local-data-provider";
import { useShopSettings } from "@/components/shop-settings-provider";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { TranslationKey } from "@/lib/i18n";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import type { ClosingDay } from "@/lib/closing/compute";
import { syncNow } from "@/lib/db/sync";
import { usePendingSyncIds, usePrintPrefs } from "@/lib/db/hooks";
import {
  getClosingDay,
  getClosingHistory,
  saveLocalClosing,
} from "@/lib/closing/local";
import { businessDateKey } from "@/lib/db/dates";
import {
  formatMoney,
  formatOrderDateTime,
  formatQuantity,
  roundMoney,
} from "@/lib/orders/format";
import type { DailyClosing } from "@/lib/supabase/database.types";

type ClosingClientProps = {
  initialDay: ClosingDay;
  initialHistory: DailyClosing[];
  /** Changes when cached rows change, so the day totals refresh. */
  dataVersion?: string;
};

const longDateFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const clockFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi",
  hour: "numeric",
  minute: "2-digit",
});

function parseDateKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day));
}

function formatLongDate(key: string) {
  return longDateFormatter.format(parseDateKey(key));
}

function formatShortDate(key: string) {
  return shortDateFormatter.format(parseDateKey(key));
}

function shiftDateKey(key: string, days: number) {
  const date = parseDateKey(key);
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

function differenceLabel(
  difference: number,
  t: (key: TranslationKey) => string,
) {
  if (difference === 0) {
    return t("closing.matches");
  }

  return difference < 0 ? t("closing.short") : t("closing.extra");
}

export function ClosingClient({
  initialDay,
  initialHistory,
  dataVersion,
}: ClosingClientProps) {
  const { language, t } = useTranslation();
  const printPrefs = usePrintPrefs();
  const { currencySymbol, shopName, dayCutoffTime } = useShopSettings();
  const todayKey = useMemo(
    () => businessDateKey(new Date(), dayCutoffTime),
    [dayCutoffTime],
  );

  const [day, setDay] = useState<ClosingDay>(initialDay);
  const [history, setHistory] = useState<DailyClosing[]>(initialHistory);
  const pendingClosingIds = usePendingSyncIds("daily_closings");
  const { pendingCount, isOnline, isSyncing, sync } = useLocalDataStatus();
  // Failed pushes stay in the queue, so pendingCount covers both
  // "waiting to sync" and "failed" items.
  const unsyncedCount = pendingCount;
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [openingCash, setOpeningCash] = useState(
    initialDay.closing ? String(initialDay.closing.opening_cash) : "0",
  );
  const [countedCash, setCountedCash] = useState(
    initialDay.closing ? String(initialDay.closing.counted_cash) : "",
  );
  const [cashError, setCashError] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [ackUnsynced, setAckUnsynced] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [detail, setDetail] = useState<DailyClosing | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!message) {
      return;
    }

    const timer = window.setTimeout(() => setMessage(null), 4000);

    return () => window.clearTimeout(timer);
  }, [message]);

  // New local rows arrive: refresh the totals without touching cash inputs.
  useEffect(() => {
    if (dataVersion === undefined) {
      return;
    }

    let active = true;

    void (async () => {
      try {
        const [nextDay, nextHistory] = await Promise.all([
          getClosingDay(day.dateKey),
          getClosingHistory(),
        ]);

        if (!active) {
          return;
        }

        setDay(nextDay);
        setHistory(nextHistory);
      } catch {
        // Keep the totals already on screen.
      }
    })();

    return () => {
      active = false;
    };
    // Re-read only when the cache or the selected date changes.
  }, [dataVersion, day.dateKey]);

  const loadDate = useCallback(
    async (nextKey: string) => {
      if (!nextKey || nextKey > todayKey) {
        return;
      }

      setIsLoading(true);
      setLoadError(null);
      setCashError(null);

      try {
        const next = await getClosingDay(nextKey);

        setDay(next);
        setOpeningCash(next.closing ? String(next.closing.opening_cash) : "0");
        setCountedCash(next.closing ? String(next.closing.counted_cash) : "");
      } catch {
        setLoadError(t("closing.loadError"));
      } finally {
        setIsLoading(false);
      }
    },
    [todayKey, t],
  );

  const { metrics, items, closing } = day;

  const openingValue = Math.max(0, Number(openingCash) || 0);
  const countedValue = Math.max(0, Number(countedCash) || 0);
  const expectedCash = roundMoney(
    openingValue + metrics.totalSales - metrics.totalExpenses,
  );
  const difference = roundMoney(countedValue - expectedCash);
  const matches = difference === 0;

  function requestClose() {
    if (!countedCash.trim() || !Number.isFinite(Number(countedCash))) {
      setCashError(t("closing.errorCountedRequired"));
      return;
    }

    if (Number(countedCash) < 0) {
      setCashError(t("closing.errorCountedNegative"));
      return;
    }

    setCashError(null);
    setSaveError(null);
    setAckUnsynced(false);
    setConfirmOpen(true);
  }

  async function handleConfirmClose() {
    if (isSaving) {
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    const result = await saveLocalClosing(
      day.dateKey,
      openingValue,
      countedValue,
    );

    setIsSaving(false);

    if (!result.ok) {
      setSaveError(result.message);
      return;
    }

    void syncNow();
    setDay((prev) => ({ ...prev, closing: result.closing }));
    setHistory((prev) => [
      result.closing,
      ...prev.filter(
        (record) => record.closing_date !== result.closing.closing_date,
      ),
    ]);
    setOpeningCash(String(result.closing.opening_cash));
    setCountedCash(String(result.closing.counted_cash));
    setConfirmOpen(false);
    setMessage(
      t("closing.savedFor", {
        date: formatLongDate(result.closing.closing_date),
      }),
    );
  }

  const summaryCards = [
    {
      label: t("closing.totalSales"),
      value: formatMoney(metrics.totalSales, currencySymbol),
      note: t(
        items.length === 1
          ? "closing.productsSoldOne"
          : "closing.productsSoldMany",
        { count: items.length },
      ),
      icon: Banknote,
      iconClass: "bg-orange-100 text-orange-700",
      valueClass: "text-stone-900",
    },
    {
      label: t("closing.totalOrders"),
      value: String(metrics.totalOrders),
      note: t("closing.allTokens"),
      icon: ReceiptText,
      iconClass: "bg-amber-100 text-amber-700",
      valueClass: "text-stone-900",
    },
    {
      label: t("closing.servedOrders"),
      value: String(metrics.servedOrders),
      note: t("closing.completed"),
      icon: CheckCircle2,
      iconClass: "bg-emerald-100 text-emerald-700",
      valueClass: "text-emerald-700",
    },
    {
      label: t("closing.pendingOrders"),
      value: String(metrics.pendingOrders),
      note:
        metrics.pendingOrders > 0
          ? t("closing.notServedYet")
          : t("closing.noneWaiting"),
      icon: Clock3,
      iconClass: "bg-amber-100 text-amber-700",
      valueClass:
        metrics.pendingOrders > 0 ? "text-amber-700" : "text-stone-900",
    },
    {
      label: t("closing.cancelledOrders"),
      value: String(metrics.cancelledOrders),
      note: t("print.cancelled"),
      icon: XCircle,
      iconClass: "bg-red-100 text-red-700",
      valueClass:
        metrics.cancelledOrders > 0 ? "text-red-700" : "text-stone-900",
    },
    {
      label: t("closing.totalExpenses"),
      value: formatMoney(metrics.totalExpenses, currencySymbol),
      note: t("closing.recordedToday"),
      icon: TrendingDown,
      iconClass: "bg-red-100 text-red-700",
      valueClass: "text-stone-900",
    },
    {
      label: t("closing.netProfit"),
      value: formatMoney(metrics.netProfit, currencySymbol),
      note: t("closing.salesMinusExpenses"),
      icon: Wallet,
      iconClass:
        metrics.netProfit >= 0
          ? "bg-emerald-100 text-emerald-700"
          : "bg-red-100 text-red-700",
      valueClass:
        metrics.netProfit >= 0 ? "text-emerald-700" : "text-red-700",
    },
  ];

  const differenceTone = matches
    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
    : "border-red-200 bg-red-50 text-red-900";

  return (
    <article className="mx-auto w-full max-w-7xl" aria-busy={isLoading}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            <span className="size-1.5 rounded-full bg-orange-500" />
            {t("closing.badge")}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
            {t("closing.title")}
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
            {t("closing.subtitle")}
          </p>
        </div>
      </header>

      {/* Date selector */}
      <div className="mt-5 flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t("closing.previousDay")}
          onClick={() => loadDate(shiftDateKey(day.dateKey, -1))}
          disabled={isLoading}
          className="size-12 shrink-0 rounded-lg border-orange-100 bg-white text-stone-600 hover:bg-orange-50 hover:text-orange-700"
        >
          <ChevronLeft
            className="size-5 rtl:-scale-x-100"
            aria-hidden="true"
          />
        </Button>

        <div className="relative min-w-0 flex-1">
          <CalendarDays
            className="pointer-events-none absolute top-1/2 inset-s-3.5 size-4 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <Input
            type="date"
            value={day.dateKey}
            max={todayKey}
            onChange={(event) => {
              if (event.target.value) {
                void loadDate(event.target.value);
              }
            }}
            disabled={isLoading}
            aria-label={t("closing.dateAria")}
            className="h-12 rounded-lg border-orange-100 bg-white ps-10 text-base font-semibold"
          />
        </div>

        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t("closing.nextDay")}
          onClick={() => loadDate(shiftDateKey(day.dateKey, 1))}
          disabled={isLoading || day.dateKey >= todayKey}
          className="size-12 shrink-0 rounded-lg border-orange-100 bg-white text-stone-600 hover:bg-orange-50 hover:text-orange-700"
        >
          <ChevronRight
            className="size-5 rtl:-scale-x-100"
            aria-hidden="true"
          />
        </Button>

        {day.dateKey !== todayKey ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => loadDate(todayKey)}
            disabled={isLoading}
            className="h-12 shrink-0 rounded-lg border-orange-100 bg-white px-3 text-sm font-bold text-orange-700 hover:bg-orange-50"
          >
            {t("closing.today")}
          </Button>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-stone-500">
        <span>{formatLongDate(day.dateKey)}</span>
        <span aria-hidden="true">·</span>
        <span>Asia/Karachi</span>
        {isLoading ? (
          <span className="flex items-center gap-1 text-orange-700">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            {t("closing.loading")}
          </span>
        ) : null}
      </div>

      {closing ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            {t("closing.dayClosed")}
          </span>
          <span className="text-xs font-semibold text-stone-500">
            {t("closing.savedAt", {
              time: formatOrderDateTime(closing.closed_at),
            })}
          </span>
        </div>
      ) : null}

      {!day.closingTableReady ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm leading-6 font-semibold text-amber-900"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>{t("closing.tableMissing")}</span>
        </div>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 font-semibold text-red-800"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>{translateServerMessage(loadError, t)}</span>
        </div>
      ) : null}

      {metrics.pendingOrders > 0 ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm leading-6 font-semibold text-amber-900"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <span>
            {t(
              metrics.pendingOrders === 1
                ? "closing.pendingBannerOne"
                : "closing.pendingBannerMany",
              { count: metrics.pendingOrders },
            )}
          </span>
        </div>
      ) : null}

      {/* Summary cards */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {summaryCards.map((card, index) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className={`rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-5 ${
                index === summaryCards.length - 1 ? "col-span-2 sm:col-span-1" : ""
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg sm:size-9 ${card.iconClass}`}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <p className="text-[10px] leading-tight font-bold tracking-wide text-stone-500 uppercase sm:text-xs">
                  {card.label}
                </p>
              </div>
              <p
                className={`mt-3 text-lg leading-tight font-extrabold tracking-tight wrap-break-word tabular-nums sm:text-2xl ${card.valueClass}`}
              >
                {card.value}
              </p>
              <p className="mt-1 truncate text-[11px] font-semibold text-stone-500 sm:text-xs">
                {card.note}
              </p>
            </div>
          );
        })}
      </div>

      {/* Items sold */}
      <section className="mt-4 rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
            <PackageOpen className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-stone-900 sm:text-lg">
              {t("closing.itemsSold")}
            </h2>
            <p className="text-xs font-semibold text-stone-500 sm:text-sm">
              {items.length === 0
                ? t("closing.nothingSoldDate")
                : t(
                    items.length === 1
                      ? "closing.countProductOne"
                      : "closing.countProductMany",
                    {
                      count: items.length,
                      amount: formatMoney(
                        metrics.totalSales,
                        currencySymbol,
                      ),
                    },
                  )}
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="mt-4 rounded-xl border-2 border-dashed border-orange-100 bg-orange-50/30 px-4 py-8 text-center">
            <p className="text-sm font-bold text-stone-900">
              {t("closing.noItemsSold")}
            </p>
            <p className="mt-1 text-xs font-semibold text-stone-500">
              {t("closing.generatedTokensListed")}
            </p>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-orange-100">
            {items.map((item) => (
              <li
                key={`${item.productName}-${item.priceType}`}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-stone-900">
                    {item.productName}
                  </p>
                  <p className="text-xs font-semibold text-stone-500 tabular-nums">
                    {formatQuantity(item.quantity, item.priceType)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-extrabold text-stone-900 tabular-nums">
                  {formatMoney(item.revenue, currencySymbol)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Cash count */}
      <section className="mt-4 rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <Wallet className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-stone-900 sm:text-lg">
              {t("closing.cashCount")}
            </h2>
            <p className="text-xs font-semibold text-stone-500 sm:text-sm">
              {t("closing.cashFormula")}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label
              htmlFor="opening-cash"
              className="mb-1.5 block text-sm font-bold text-stone-800"
            >
              {t("closing.openingCash")}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-bold text-stone-500">
                {currencySymbol}
              </span>
              <Input
                id="opening-cash"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={openingCash}
                onChange={(event) => setOpeningCash(event.target.value)}
                placeholder="0"
                className="h-12 rounded-lg border-orange-200 bg-orange-50/40 pl-11 text-base font-semibold"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="counted-cash"
              className="mb-1.5 block text-sm font-bold text-stone-800"
            >
              {t("closing.countedCash")}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-bold text-stone-500">
                {currencySymbol}
              </span>
              <Input
                id="counted-cash"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={countedCash}
                onChange={(event) => {
                  setCountedCash(event.target.value);
                  setCashError(null);
                }}
                placeholder="0"
                className="h-12 rounded-lg border-orange-200 bg-orange-50/40 pl-11 text-base font-semibold"
              />
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3.5">
            <p className="text-[11px] font-bold tracking-wide text-stone-500 uppercase">
              {t("closing.expectedCash")}
            </p>
            <p className="mt-1 text-lg font-extrabold text-stone-900 tabular-nums">
              {formatMoney(expectedCash, currencySymbol)}
            </p>
          </div>

          <div
            className={`rounded-xl border px-4 py-3.5 ${differenceTone}`}
            role="status"
            aria-live="polite"
          >
            <p className="text-[11px] font-bold tracking-wide uppercase opacity-80">
              {t("closing.difference")} · {differenceLabel(difference, t)}
            </p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">
              {formatMoney(Math.abs(difference), currencySymbol)}
            </p>
          </div>
        </div>

        {cashError ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 font-semibold text-red-800"
          >
            {cashError}
          </p>
        ) : null}

        {unsyncedCount > 0 ? (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm leading-6 font-semibold text-amber-900">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                {t(
                  unsyncedCount === 1
                    ? "closing.unsyncedOne"
                    : "closing.unsyncedMany",
                  { count: unsyncedCount },
                )}
              </span>
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={sync}
              disabled={!isOnline || isSyncing}
              className="h-11 shrink-0 gap-2 rounded-lg border-amber-300 bg-white px-4 text-sm font-bold text-amber-800 hover:bg-amber-100"
            >
              {isSyncing ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4" aria-hidden="true" />
              )}
              {t("settings.syncNow")}
            </Button>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            disabled={isLoading}
            className="h-12 w-full gap-2 rounded-lg border-orange-200 bg-white px-4 text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
          >
            <Printer className="size-4" aria-hidden="true" />
            {t("closing.printSummary")}
          </Button>

          <Button
            type="button"
            onClick={requestClose}
            disabled={isLoading || isSaving}
            className="h-12 w-full gap-2 rounded-lg bg-orange-700 px-4 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:ms-auto sm:w-auto"
          >
            <Lock className="size-4" aria-hidden="true" />
            {closing ? t("closing.update") : t("closing.closeDay")}
          </Button>
        </div>
      </section>

      {/* Closing history */}
      <section className="mt-4 rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-stone-900 sm:text-lg">
              {t("closing.history")}
            </h2>
            <p className="text-xs font-semibold text-stone-500 sm:text-sm">
              {history.length === 0
                ? t("closing.noDaysClosed")
                : t(
                    history.length === 1
                      ? "closing.recordOne"
                      : "closing.recordMany",
                    { count: history.length },
                  )}
            </p>
          </div>
        </div>

        {history.length === 0 ? (
          <div className="mt-4 rounded-xl border-2 border-dashed border-orange-100 bg-orange-50/30 px-4 py-8 text-center">
            <p className="text-sm font-bold text-stone-900">
              {t("closing.nothingHere")}
            </p>
            <p className="mt-1 text-xs font-semibold text-stone-500">
              {t("closing.historyHint")}
            </p>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-orange-100">
            {history.map((record) => {
              const recordDifference = record.difference;
              const recordMatches = recordDifference === 0;

              return (
                <li key={record.id}>
                  <button
                    type="button"
                    onClick={() => setDetail(record)}
                    className="flex min-h-16 w-full items-center gap-3 rounded-lg px-1 py-2.5 text-start transition-colors hover:bg-orange-50 focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:outline-none"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
                      <CalendarDays className="size-4" aria-hidden="true" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-stone-900">
                        {formatShortDate(record.closing_date)}
                      </p>
                      <p className="truncate text-xs font-semibold text-stone-500">
                        {t("closing.historyMeta", {
                          orders: record.total_orders,
                          time: clockFormatter.format(
                            new Date(record.closed_at),
                          ),
                        })}
                      </p>
                      {pendingClosingIds.includes(record.id) ? (
                        <span className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold tracking-[0.06em] text-amber-800 uppercase">
                          {t("sync.waiting")}
                        </span>
                      ) : null}
                    </div>

                    <div className="shrink-0 text-end">
                      <p className="text-sm font-extrabold text-stone-900 tabular-nums">
                        {formatMoney(record.net_profit, currencySymbol)}
                      </p>
                      <p
                        className={`text-[11px] font-bold ${
                          recordMatches ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {recordMatches
                          ? t("closing.cashMatched")
                          : `${differenceLabel(recordDifference, t)} ${formatMoney(
                              Math.abs(recordDifference),
                              currencySymbol,
                            )}`}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Close confirmation */}
      <AlertDialog
        open={confirmOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isSaving) {
            setConfirmOpen(false);
            setSaveError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-orange-100 text-orange-700">
              <Lock className="size-5" aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {closing ? t("closing.updateTitle") : t("closing.closeTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("closing.confirmBase", {
                date: formatLongDate(day.dateKey),
                orders: metrics.totalOrders,
              })}{" "}
              {closing ? t("closing.confirmReplace") : t("closing.confirmNew")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <dl className="divide-y divide-orange-100 rounded-xl border border-orange-100 bg-orange-50/40 px-4">
            {[
              {
                label: t("closing.totalSales"),
                value: formatMoney(metrics.totalSales, currencySymbol),
              },
              {
                label: t("closing.totalExpenses"),
                value: formatMoney(metrics.totalExpenses, currencySymbol),
              },
              {
                label: t("closing.expectedCash"),
                value: formatMoney(expectedCash, currencySymbol),
              },
              {
                label: t("closing.countedCash"),
                value: formatMoney(countedValue, currencySymbol),
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <dt className="text-sm font-semibold text-stone-600">
                  {row.label}
                </dt>
                <dd className="text-sm font-extrabold text-stone-900 tabular-nums">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>

          <div
            className={`flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-sm font-bold ${
              matches
                ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-100"
                : "bg-red-50 text-red-900 ring-1 ring-red-100"
            }`}
          >
            <span>
              {t("closing.difference")} · {differenceLabel(difference, t)}
            </span>
            <span className="tabular-nums">
              {formatMoney(Math.abs(difference), currencySymbol)}
            </span>
          </div>

          {metrics.pendingOrders > 0 ? (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm leading-6 font-semibold text-amber-900">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              {t(
                metrics.pendingOrders === 1
                  ? "closing.pendingConfirmOne"
                  : "closing.pendingConfirmMany",
                { count: metrics.pendingOrders },
              )}
            </p>
          ) : null}

          {unsyncedCount > 0 ? (
            <div className="space-y-2.5">
              <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm leading-6 font-semibold text-amber-900">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                {t("closing.unsyncedConfirm", { count: unsyncedCount })}
              </p>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5">
                <input
                  type="checkbox"
                  checked={ackUnsynced}
                  onChange={(event) => setAckUnsynced(event.target.checked)}
                  className="size-5 shrink-0 accent-orange-600"
                />
                <span className="text-sm font-bold text-amber-900">
                  {t("closing.ackUnsynced")}
                </span>
              </label>
            </div>
          ) : null}

          {saveError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
            >
              {translateServerMessage(saveError, t)}
            </p>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isSaving}
              className="h-11 w-full rounded-lg border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isSaving || (unsyncedCount > 0 && !ackUnsynced)}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmClose();
              }}
              className="h-11 w-full gap-2 rounded-lg text-sm font-bold sm:w-auto"
            >
              {isSaving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Lock className="size-4" aria-hidden="true" />
              )}
              {isSaving
                ? t("closing.saving")
                : closing
                  ? t("closing.updateAction")
                  : t("closing.closeAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* History detail */}
      <Dialog
        open={detail !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDetail(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {detail ? formatLongDate(detail.closing_date) : t("closing.title")}
            </DialogTitle>
            <DialogDescription>
              {detail
                ? t("closing.closedAt", {
                    time: formatOrderDateTime(detail.closed_at),
                  })
                : null}
            </DialogDescription>
          </DialogHeader>

          {detail ? (
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {t("closing.dayClosed")}
              </span>

              <dl className="divide-y divide-orange-100 rounded-xl border border-orange-100 bg-orange-50/40 px-4">
                {[
                  {
                    label: t("closing.totalSales"),
                    value: formatMoney(detail.total_sales, currencySymbol),
                  },
                  {
                    label: t("closing.totalOrders"),
                    value: String(detail.total_orders),
                  },
                  {
                    label: t("closing.servedOrders"),
                    value: String(detail.served_orders),
                  },
                  {
                    label: t("closing.pendingOrders"),
                    value: String(detail.pending_orders),
                  },
                  {
                    label: t("closing.cancelledOrders"),
                    value: String(detail.cancelled_orders),
                  },
                  {
                    label: t("closing.totalExpenses"),
                    value: formatMoney(detail.total_expenses, currencySymbol),
                  },
                  {
                    label: t("closing.netProfit"),
                    value: formatMoney(detail.net_profit, currencySymbol),
                  },
                  {
                    label: t("closing.openingCash"),
                    value: formatMoney(detail.opening_cash, currencySymbol),
                  },
                  {
                    label: t("closing.countedCash"),
                    value: formatMoney(detail.counted_cash, currencySymbol),
                  },
                  {
                    label: t("closing.difference"),
                    value: `${differenceLabel(detail.difference, t)} · ${formatMoney(
                      Math.abs(detail.difference),
                      currencySymbol,
                    )}`,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <dt className="text-sm font-semibold text-stone-600">
                      {row.label}
                    </dt>
                    <dd className="text-sm font-extrabold text-stone-900 tabular-nums">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDetail(null)}
              className="h-11 w-full rounded-lg border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {message ? (
        <div className="pointer-events-none fixed inset-x-4 bottom-32 z-40 flex justify-center sm:inset-x-auto sm:inset-e-6 sm:bottom-28">
          <div
            role="status"
            aria-live="polite"
            className="flex w-full max-w-md items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 font-semibold text-emerald-800 shadow-[0_18px_50px_-20px_rgba(6,78,59,0.45)]"
          >
            <CheckCircle2
              className="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <span>{message}</span>
          </div>
        </div>
      ) : null}

      {/* Thermal Printer Summary - hidden on screen, visible in print */}
      <div
        className="thermal-receipt"
        lang={language}
        data-paper={printPrefs.paperWidth}
      >
        <div className="receipt-page" dir={language === "ur" ? "rtl" : "ltr"}>
          <header className="text-center">
            <h2 className="text-base font-bold tracking-[0.12em] uppercase">
              {shopName}
            </h2>
            <p className="mt-0.5 text-[10px] font-bold tracking-[0.2em] uppercase">
              {t("print.dailyClosing")}
            </p>
          </header>

          <div className="mt-2 border-y border-dashed border-black py-2 text-center">
            <p className="text-[11px] font-bold">
              {formatLongDate(day.dateKey)}
            </p>
            <p className="text-[10px]">
              {closing
                ? t("closing.closedAt", {
                    time: formatOrderDateTime(closing.closed_at),
                  })
                : t("print.draft")}
            </p>
          </div>

          <div className="mt-1 divide-y divide-dashed">
            {[
              {
                label: t("closing.totalSales"),
                value: formatMoney(metrics.totalSales, currencySymbol),
              },
              {
                label: t("closing.totalOrders"),
                value: String(metrics.totalOrders),
              },
              {
                label: t("print.served"),
                value: String(metrics.servedOrders),
              },
              {
                label: t("print.pending"),
                value: String(metrics.pendingOrders),
              },
              {
                label: t("print.cancelled"),
                value: String(metrics.cancelledOrders),
              },
              {
                label: t("print.expenses"),
                value: formatMoney(metrics.totalExpenses, currencySymbol),
              },
              {
                label: t("closing.netProfit"),
                value: formatMoney(metrics.netProfit, currencySymbol),
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-2 py-1"
              >
                <span className="text-[11px]">{row.label}</span>
                <span className="text-[11px] font-bold tabular-nums">
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-1 divide-y divide-dashed border-t border-dashed border-black pt-1">
            {[
              {
                label: t("closing.openingCash"),
                value: formatMoney(openingValue, currencySymbol),
              },
              {
                label: t("closing.countedCash"),
                value: formatMoney(countedValue, currencySymbol),
              },
              {
                label: t("closing.expectedCash"),
                value: formatMoney(expectedCash, currencySymbol),
              },
              {
                label: t("closing.difference"),
                value: `${differenceLabel(difference, t)} ${formatMoney(
                  Math.abs(difference),
                  currencySymbol,
                )}`,
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-2 py-1"
              >
                <span className="text-[11px]">{row.label}</span>
                <span className="text-[11px] font-bold tabular-nums">
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          {metrics.pendingOrders > 0 ? (
            <p className="mt-2 text-center text-[10px] font-bold uppercase">
              {t(
                metrics.pendingOrders === 1
                  ? "print.pendingOne"
                  : "print.pendingMany",
                { count: metrics.pendingOrders },
              )}
            </p>
          ) : null}

          <p className="mt-2 text-center text-[10px] font-bold tracking-[0.15em] uppercase">
            {closing ? t("print.dayClosed") : t("print.summaryOnly")}
          </p>

          <footer className="mt-2 border-t border-dashed border-black pt-2 text-center">
            <p className="text-[10px]">{t("print.keepSlip")}</p>
          </footer>
        </div>
      </div>
    </article>
  );
}
