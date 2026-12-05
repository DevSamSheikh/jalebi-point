"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  DollarSign,
  Loader2,
  PackageOpen,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useTranslation } from "@/components/language-provider";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { syncNow } from "@/lib/db/sync";
import { usePendingSyncIds } from "@/lib/db/hooks";
import {
  createExpense,
  deleteExpense,
  updateExpense,
} from "@/lib/expenses/local";
import { businessDateKey } from "@/lib/db/dates";
import {
  formatMoney,
  formatOrderItemQuantity,
} from "@/lib/orders/format";
import {
  type RevenueData,
  type RevenueRange,
  type TimePeriod,
} from "@/lib/revenue/actions";
import { getRevenueData } from "@/lib/revenue/local";
import type { Expense } from "@/lib/supabase/database.types";

type RevenueClientProps = {
  initialPeriod: TimePeriod;
  initialData: RevenueData;
  /** Changes when cached rows change, so the current period refreshes. */
  dataVersion?: string;
};

const EXPENSE_CATEGORIES = ["Ingredients", "Gas", "Staff", "Other"] as const;

const PERIODS: {
  id: TimePeriod;
  labelKey: TranslationKey;
  mobileKey: TranslationKey;
  shortKey: TranslationKey;
}[] = [
  {
    id: "today",
    labelKey: "revenue.today",
    mobileKey: "revenue.today",
    shortKey: "revenue.rangeToday",
  },
  {
    id: "week",
    labelKey: "revenue.week",
    mobileKey: "revenue.weekShort",
    shortKey: "revenue.rangeWeek",
  },
  {
    id: "month",
    labelKey: "revenue.month",
    mobileKey: "revenue.monthShort",
    shortKey: "revenue.rangeMonth",
  },
  {
    id: "custom",
    labelKey: "revenue.custom",
    mobileKey: "revenue.custom",
    shortKey: "revenue.rangeCustom",
  },
];

const CATEGORY_KEYS: Record<(typeof EXPENSE_CATEGORIES)[number], TranslationKey> =
  {
    Ingredients: "expense.categoryIngredients",
    Gas: "expense.categoryGas",
    Staff: "expense.categoryStaff",
    Other: "expense.categoryOther",
  };

const dayLabelFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

const fullDayFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

function parseDateKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day));
}

function formatDayLabel(key: string) {
  return dayLabelFormatter.format(parseDateKey(key));
}

function formatCompactMoney(value: number) {
  const rounded = Math.round(value);
  const absolute = Math.abs(rounded);

  if (absolute >= 1_000_000) {
    return `${(rounded / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }

  if (absolute >= 1_000) {
    return `${(rounded / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }

  return String(rounded);
}

type SalesTooltipProps = {
  active?: boolean;
  label?: string | number;
  payload?: { dataKey?: string | number; value?: number | string }[];
};

function SalesTooltip({ active, label, payload }: SalesTooltipProps) {
  const { t } = useTranslation();
  const { currencySymbol } = useShopSettings();

  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const sales = Number(
    payload.find((entry) => entry.dataKey === "sales")?.value ?? 0,
  );
  const expenses = Number(
    payload.find((entry) => entry.dataKey === "expenses")?.value ?? 0,
  );

  return (
    <div className="rounded-xl border border-orange-100 bg-white px-3.5 py-2.5 shadow-xl shadow-orange-900/10">
      <p className="text-[11px] font-bold tracking-wide text-stone-500 uppercase">
        {typeof label === "string"
          ? fullDayFormatter.format(parseDateKey(label))
          : label}
      </p>
      <div className="mt-1.5 space-y-1">
        <p className="flex items-center justify-between gap-6 text-sm font-bold text-stone-900">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-orange-600" />
            {t("revenue.sales")}
          </span>
          <span className="tabular-nums">
            {formatMoney(sales, currencySymbol)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-6 text-sm font-semibold text-stone-600">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-red-400" />
            {t("revenue.expenses")}
          </span>
          <span className="tabular-nums">
            {formatMoney(expenses, currencySymbol)}
          </span>
        </p>
      </div>
    </div>
  );
}

export function RevenueClient({
  initialPeriod,
  initialData,
  dataVersion,
}: RevenueClientProps) {
  const { t } = useTranslation();
  const { currencySymbol, dayCutoffTime } = useShopSettings();
  const [period, setPeriod] = useState<TimePeriod>(initialPeriod);
  const [data, setData] = useState<RevenueData>(initialData);
  const [customRange, setCustomRange] = useState<RevenueRange | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [dateDialogOpen, setDateDialogOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(initialData.startKey);
  const [draftEnd, setDraftEnd] = useState(initialData.endKey);
  const [dateError, setDateError] = useState<string | null>(null);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseForm, setExpenseForm] = useState({
    title: "",
    amount: "",
    category: "Ingredients",
    expenseDate: businessDateKey(new Date(), dayCutoffTime),
  });
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [isDeletingExpense, setIsDeletingExpense] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const pendingExpenseIds = usePendingSyncIds("expenses");

  const requestId = useRef(0);
  const todayKey = useMemo(
    () => businessDateKey(new Date(), dayCutoffTime),
    [dayCutoffTime],
  );

  useEffect(() => {
    if (!successMessage) {
      return;
    }

    const timer = window.setTimeout(() => setSuccessMessage(null), 4000);

    return () => window.clearTimeout(timer);
  }, [successMessage]);

  const loadRevenue = useCallback(
    async (nextPeriod: TimePeriod, range?: RevenueRange) => {
      const currentRequest = requestId.current + 1;
      requestId.current = currentRequest;
      setIsLoading(true);

      const nextData = await getRevenueData(nextPeriod, range);

      if (requestId.current !== currentRequest) {
        return;
      }

      setData(nextData);
      setIsLoading(false);
    },
    [],
  );

  // Realtime/local changes should refresh whatever period is on screen.
  useEffect(() => {
    if (dataVersion === undefined) {
      return;
    }

    const timer = window.setTimeout(() => {
      void loadRevenue(period, customRange ?? undefined);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [dataVersion, period, customRange, loadRevenue]);

  function openDateDialog() {
    const base = customRange ?? {
      startKey: data.startKey,
      endKey: data.endKey,
    };

    setDraftStart(base.startKey);
    setDraftEnd(base.endKey);
    setDateError(null);
    setDateDialogOpen(true);
  }

  function applyCustomRange() {
    if (!draftStart || !draftEnd) {
      setDateError(t("dateRange.errorBoth"));
      return;
    }

    if (draftStart > draftEnd) {
      setDateError(t("dateRange.errorOrder"));
      return;
    }

    const range = { startKey: draftStart, endKey: draftEnd };

    setCustomRange(range);
    setPeriod("custom");
    setDateError(null);
    setDateDialogOpen(false);
    void loadRevenue("custom", range);
  }

  function handlePeriodChange(nextPeriod: TimePeriod) {
    if (nextPeriod === "custom") {
      openDateDialog();
      return;
    }

    if (nextPeriod === period) {
      return;
    }

    setPeriod(nextPeriod);
    setCustomRange(null);
    void loadRevenue(nextPeriod);
  }

  function handleRefresh() {
    void loadRevenue(period, customRange ?? undefined);
  }

  function openAddExpenseDialog() {
    setEditingExpense(null);
    setExpenseForm({
      title: "",
      amount: "",
      category: "Ingredients",
      expenseDate: businessDateKey(new Date(), dayCutoffTime),
    });
    setExpenseError(null);
    setExpenseDialogOpen(true);
  }

  function openEditExpenseDialog(expense: Expense) {
    setEditingExpense(expense);
    setExpenseForm({
      title: expense.title,
      amount: String(expense.amount),
      category: expense.category,
      expenseDate: expense.expense_date,
    });
    setExpenseError(null);
    setExpenseDialogOpen(true);
  }

  function closeExpenseDialog() {
    setExpenseDialogOpen(false);
    setEditingExpense(null);
    setExpenseError(null);
  }

  async function handleSaveExpense() {
    if (isSavingExpense) {
      return;
    }

    const amount = Number(expenseForm.amount);

    if (!expenseForm.title.trim()) {
      setExpenseError(t("expense.errorTitle"));
      return;
    }

    if (
      !expenseForm.amount.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setExpenseError(t("expense.errorAmount"));
      return;
    }

    if (!expenseForm.expenseDate) {
      setExpenseError(t("expense.errorDate"));
      return;
    }

    setIsSavingExpense(true);
    setExpenseError(null);

    const result = editingExpense
      ? await updateExpense(
          editingExpense.id,
          expenseForm.title,
          amount,
          expenseForm.category,
          expenseForm.expenseDate,
        )
      : await createExpense(
          expenseForm.title,
          amount,
          expenseForm.category,
          expenseForm.expenseDate,
        );

    setIsSavingExpense(false);

    if (result.ok) {
      void syncNow();
      const wasEditing = editingExpense !== null;

      closeExpenseDialog();
      setSuccessMessage(
        wasEditing ? t("expense.updated") : t("expense.added"),
      );
      void loadRevenue(period, customRange ?? undefined);
    } else {
      setExpenseError(result.message);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeletingExpense) {
      return;
    }

    setIsDeletingExpense(true);
    setDeleteError(null);

    const result = await deleteExpense(deleteTarget.id);

    setIsDeletingExpense(false);

    if (result.ok) {
      void syncNow();
      setDeleteTarget(null);
      setSuccessMessage(t("expense.deleted"));
      void loadRevenue(period, customRange ?? undefined);
    } else {
      setDeleteError(result.message);
    }
  }

  const { metrics, dailySales, topProducts, expenses } = data;

  const periodCopy =
    PERIODS.find((option) => option.id === period) ?? PERIODS[0];

  const rangeLabel = useMemo(() => {
    const start = dayLabelFormatter.format(parseDateKey(data.startKey));
    const end = dayLabelFormatter.format(parseDateKey(data.endKey));

    return start === end ? start : `${start} – ${end}`;
  }, [data.startKey, data.endKey]);

  const profitMargin =
    metrics.totalSales > 0
      ? Math.round((metrics.netProfit / metrics.totalSales) * 100)
      : 0;

  const hasChartData = dailySales.some(
    (day) => day.sales > 0 || day.expenses > 0,
  );

  const summaryCards = [
    {
      label: t("revenue.sales"),
      value: formatMoney(metrics.totalSales, currencySymbol),
      note: t(periodCopy.shortKey),
      icon: DollarSign,
      iconClass: "bg-orange-100 text-orange-700",
      valueClass: "text-stone-900",
    },
    {
      label: t("revenue.orders"),
      value: String(metrics.totalOrders),
      note:
        metrics.totalOrders > 0
          ? t("revenue.avgOrder", {
              amount: formatMoney(metrics.averageOrder, currencySymbol),
            })
          : t("revenue.noOrdersYet"),
      icon: PackageOpen,
      iconClass: "bg-amber-100 text-amber-700",
      valueClass: "text-stone-900",
    },
    {
      label: t("revenue.expenses"),
      value: formatMoney(metrics.totalExpenses, currencySymbol),
      note:
        expenses.length > 0
          ? t(
              expenses.length === 1 ? "revenue.entryOne" : "revenue.entryMany",
              { count: expenses.length },
            )
          : t("revenue.noExpensesYet"),
      icon: TrendingDown,
      iconClass: "bg-red-100 text-red-700",
      valueClass: "text-stone-900",
    },
    {
      label: t("revenue.netProfit"),
      value: formatMoney(metrics.netProfit, currencySymbol),
      note:
        metrics.totalSales > 0
          ? t("revenue.ofSales", { percent: profitMargin })
          : t("revenue.noSalesYet"),
      icon: TrendingUp,
      iconClass:
        metrics.netProfit >= 0
          ? "bg-emerald-100 text-emerald-700"
          : "bg-red-100 text-red-700",
      valueClass:
        metrics.netProfit >= 0 ? "text-emerald-700" : "text-red-700",
    },
  ];

  return (
    <article className="mx-auto w-full max-w-7xl" aria-busy={isLoading}>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[10px] font-bold tracking-[0.12em] text-orange-700 uppercase sm:text-[11px]">
            <span className="size-1.5 rounded-full bg-orange-500" />
            {t("revenue.badge")}
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-stone-900 sm:mt-3 sm:text-4xl lg:text-[2.75rem]">
            {t("revenue.title")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 sm:text-lg">
            {t("revenue.subtitle")}
          </p>
        </div>
      </header>

      <div className="mt-6 flex items-center gap-2">
        <div
          role="group"
          aria-label={t("revenue.periodAria")}
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-lg border border-orange-100 bg-white p-1 shadow-[0_16px_40px_-34px_rgba(124,45,18,0.5)]"
        >
          {PERIODS.map((option) => {
            const isActive = period === option.id;

            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handlePeriodChange(option.id)}
                className={`h-11 min-w-0 flex-1 rounded-md px-2 text-[12px] font-bold whitespace-nowrap transition-colors sm:px-3 sm:text-[13px] sm:text-sm ${
                  isActive
                    ? "bg-orange-600 text-white shadow-lg shadow-orange-600/25"
                    : "text-stone-600 hover:bg-orange-50 hover:text-orange-700"
                }`}
              >
                <span className="sm:hidden">{t(option.mobileKey)}</span>
                <span className="hidden sm:inline">{t(option.labelKey)}</span>
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={handleRefresh}
          disabled={isLoading}
          aria-label={t("revenue.refresh")}
          className="size-12 shrink-0 rounded-lg border-orange-100 bg-white text-stone-600 hover:bg-orange-50 hover:text-orange-700"
        >
          <RefreshCw
            className={`size-4 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </Button>
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-stone-500 sm:gap-2 sm:text-xs">
        <CalendarDays className="size-3 sm:size-3.5" aria-hidden="true" />
        <span>{rangeLabel}</span>
        {isLoading ? (
          <span className="text-orange-700">
            · {t("revenue.updating")}
          </span>
        ) : null}
      </div>

      {/* Summary */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="rounded-xl border border-orange-100 bg-white p-3 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-4 lg:p-5"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg sm:size-9 ${card.iconClass}`}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <p className="truncate text-[11px] font-bold tracking-wide text-stone-500 uppercase sm:text-xs">
                  {card.label}
                </p>
              </div>
              <p
                className={`mt-3 text-base leading-tight font-extrabold tracking-tight wrap-break-word tabular-nums sm:text-xl lg:text-2xl ${card.valueClass}`}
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

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* Daily chart */}
        <section className="rounded-xl border border-orange-100 bg-white p-3 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-4 lg:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
            <div>
              <h2 className="text-sm font-bold text-stone-900 sm:text-lg">
                {t("revenue.dailySales")}
              </h2>
              <p className="mt-0.5 text-[11px] font-semibold text-stone-500 sm:text-sm">
                {t("revenue.salesVsExpenses", { range: rangeLabel })}
              </p>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-bold text-stone-600 sm:gap-3 sm:text-[11px] sm:text-xs">
              <span className="flex items-center gap-1 sm:gap-1.5">
                <span className="size-2 rounded-full bg-orange-600 sm:size-2.5" />
                {t("revenue.sales")}
              </span>
              <span className="flex items-center gap-1 sm:gap-1.5">
                <span className="size-2 rounded-full bg-red-300 sm:size-2.5" />
                {t("revenue.expenses")}
              </span>
            </div>
          </div>

          {hasChartData ? (
            <div className="mt-4 h-48 w-full sm:h-64 lg:h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailySales}
                  margin={{ top: 8, right: 4, bottom: 0, left: -10 }}
                  barGap={2}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f2e2d3"
                  />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={14}
                    interval="preserveStartEnd"
                    tick={{ fontSize: 11, fill: "#78655a", fontWeight: 600 }}
                    tickFormatter={(value: string) => formatDayLabel(value)}
                  />
                  <YAxis
                    width={56}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "#78655a", fontWeight: 600 }}
                    tickFormatter={(value: number) =>
                      `${currencySymbol} ${formatCompactMoney(value)}`
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(249, 115, 22, 0.08)" }}
                    content={<SalesTooltip />}
                  />
                  <Bar
                    dataKey="sales"
                    name={t("revenue.sales")}
                    fill="#ea580c"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="expenses"
                    name={t("revenue.expenses")}
                    fill="#fca5a5"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-4 flex h-48 flex-col items-center justify-center rounded-xl border-2 border-dashed border-orange-100 bg-orange-50/30 px-4 text-center sm:h-64 lg:h-80">
              <span className="flex size-12 items-center justify-center rounded-lg bg-white text-orange-600 ring-1 ring-orange-100">
                <TrendingUp className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-stone-900">
                {t("revenue.nothingSold", {
                  range: t(periodCopy.shortKey),
                })}
              </p>
              <p className="mt-1 max-w-xs text-xs leading-5 font-semibold text-stone-500">
                {t("revenue.chartEmptyHint")}
              </p>
            </div>
          )}
        </section>

        {/* Top products */}
        <section className="rounded-xl border border-orange-100 bg-white p-3 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-4 lg:p-6">
          <h2 className="text-sm font-bold text-stone-900 sm:text-lg">
            {t("revenue.topProducts")}
          </h2>

          {topProducts.length === 0 ? (
            <div className="mt-4 flex h-40 flex-col items-center justify-center text-center sm:h-48 lg:h-56">
              <span className="flex size-12 items-center justify-center rounded-lg bg-orange-50 text-orange-500">
                <PackageOpen className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-stone-900">
                {t("revenue.noProductsSold")}
              </p>
              <p className="mt-1 max-w-56 text-xs leading-5 font-semibold text-stone-500">
                {t("revenue.topProductsHint")}
              </p>
            </div>
          ) : (
            <ol className="mt-4 space-y-2">
              {topProducts.map((product, index) => (
                <li
                  key={product.productName}
                  className="flex items-center gap-2 rounded-xl bg-orange-50 px-2 py-2 sm:gap-3 sm:px-3 sm:py-3"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white text-orange-600 shadow-sm ring-1 ring-orange-100 sm:size-10">
                    {index === 0 ? (
                      <Trophy className="size-4 sm:size-5" aria-hidden="true" />
                    ) : (
                      <span className="text-xs font-extrabold tabular-nums sm:text-sm">
                        {index + 1}
                      </span>
                    )}
                  </span>

                  <div className="flex min-w-0 flex-1 items-baseline gap-1 sm:gap-2">
                    <p className="truncate text-sm font-bold text-stone-900 sm:text-[15px]">
                      {product.productName}
                    </p>
                    <span className="shrink-0 text-[10px] font-semibold text-stone-500 sm:text-xs">
                      {formatOrderItemQuantity(
                        product.quantitySold,
                        product.priceType,
                      )}{" "}
                      {t("revenue.sold")}
                    </span>
                  </div>

                  <p className="shrink-0 text-xs font-extrabold text-stone-900 tabular-nums sm:text-sm">
                    {formatMoney(product.revenue, currencySymbol)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Expenses */}
      <section className="mt-4 rounded-xl border border-orange-100 bg-white p-3 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-4 lg:p-6">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-stone-900 sm:text-lg">
              {t("revenue.expenses")}
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-stone-500 sm:text-sm">
              {expenses.length > 0
                ? `${t(
                    expenses.length === 1
                      ? "revenue.entryOne"
                      : "revenue.entryMany",
                    { count: expenses.length },
                  )} · ${formatMoney(metrics.totalExpenses, currencySymbol)}`
                : t("revenue.nothingRecorded", {
                    range: t(periodCopy.shortKey),
                  })}
            </p>
          </div>
          <Button
            type="button"
            onClick={openAddExpenseDialog}
            aria-label={t("revenue.add")}
            className="h-10 shrink-0 gap-1 rounded-lg bg-orange-700 px-3 text-xs font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:h-11 sm:gap-1.5 sm:px-4 sm:text-sm"
          >
            <Plus className="size-3.5 sm:size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("revenue.add")}</span>
          </Button>
        </div>

        {expenses.length === 0 ? (
          <div className="mt-4 flex h-24 flex-col items-center justify-center rounded-xl border-2 border-dashed border-orange-100 bg-orange-50/30 px-4 text-center sm:h-32">
            <p className="text-sm font-bold text-stone-900">
              {t("revenue.noExpensesTitle")}
            </p>
            <p className="mt-1 text-xs font-semibold text-stone-500">
              {t("revenue.noExpensesHint")}
            </p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {expenses.map((expense) => (
              <li
                key={expense.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-100 bg-orange-50/40 p-2 sm:p-2.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-orange-700 ring-1 ring-orange-100 sm:size-9">
                    <Receipt className="size-3.5 sm:size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-stone-900 sm:text-sm">
                      {expense.title}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-stone-500 sm:text-[11px]">
                      {t(
                        CATEGORY_KEYS[
                          expense.category as keyof typeof CATEGORY_KEYS
                        ] ?? "expense.categoryOther",
                      )}{" "}
                      · {formatDayLabel(expense.expense_date)}
                    </p>
                    {pendingExpenseIds.includes(expense.id) ? (
                      <span className="mt-1 inline-flex rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.06em] text-amber-800 uppercase sm:px-2 sm:py-0.5 sm:text-[10px]">
                        {t("sync.waiting")}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="ms-auto flex items-center gap-1">
                  <p className="text-xs font-extrabold text-stone-900 tabular-nums sm:text-sm">
                    {formatMoney(expense.amount, currencySymbol)}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => openEditExpenseDialog(expense)}
                    className="rounded-lg text-stone-500 hover:bg-orange-100 hover:text-orange-700 sm:rounded-xl"
                  >
                    <Pencil className="size-3.5 sm:size-4" aria-hidden="true" />
                    <span className="sr-only">
                      {t("revenue.editExpenseAria", { title: expense.title })}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(expense);
                    }}
                    className="rounded-lg text-stone-500 hover:bg-red-50 hover:text-red-700 sm:rounded-xl"
                  >
                    <Trash2 className="size-3.5 sm:size-4" aria-hidden="true" />
                    <span className="sr-only">
                      {t("revenue.deleteExpenseAria", { title: expense.title })}
                    </span>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        open={expenseDialogOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isSavingExpense) {
            closeExpenseDialog();
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingExpense
                ? t("expense.editTitle")
                : t("expense.addTitle")}
            </DialogTitle>
            <DialogDescription>
              {editingExpense
                ? t("expense.editHint")
                : t("expense.addHint")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="expense-title"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("expense.title")}
              </label>
              <Input
                id="expense-title"
                value={expenseForm.title}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, title: e.target.value })
                }
                placeholder={t("expense.titlePlaceholder")}
                required
                className="h-11 rounded-lg border-orange-200 bg-orange-50/40"
              />
            </div>

            <div>
              <label
                htmlFor="expense-amount"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("expense.amount")}
              </label>
              <Input
                id="expense-amount"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                required
                value={expenseForm.amount}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, amount: e.target.value })
                }
                placeholder="0"
                className="h-11 rounded-lg border-orange-200 bg-orange-50/40"
              />
            </div>

            <div>
              <label
                htmlFor="expense-category"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("expense.category")}
              </label>
              <Select
                value={expenseForm.category}
                onValueChange={(value: string) =>
                  setExpenseForm({ ...expenseForm, category: value })
                }
              >
                <SelectTrigger className="h-11 rounded-lg border-orange-200 bg-orange-50/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {t(CATEGORY_KEYS[category])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label
                htmlFor="expense-date"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("expense.date")}
              </label>
              <Input
                id="expense-date"
                type="date"
                value={expenseForm.expenseDate}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, expenseDate: e.target.value })
                }
                className="h-11 rounded-lg border-orange-200 bg-orange-50/40"
              />
            </div>

            {expenseError && (
              <div
                role="alert"
                aria-live="polite"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{translateServerMessage(expenseError, t)}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closeExpenseDialog}
              disabled={isSavingExpense}
              className="h-11 w-full rounded-lg border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={handleSaveExpense}
              disabled={isSavingExpense}
              className="h-11 w-full rounded-lg bg-orange-700 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
            >
              {isSavingExpense ? (
                <>
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                  {t("expense.saving")}
                </>
              ) : editingExpense ? (
                t("expense.saveChanges")
              ) : (
                t("expense.add")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isDeletingExpense) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <Trash2 className="size-5" aria-hidden="true" />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {t("expense.deleteTitle", {
                title: deleteTarget?.title ?? "",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("expense.deleteBody", {
                amount: deleteTarget
                  ? formatMoney(deleteTarget.amount, currencySymbol)
                  : "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
            >
              {translateServerMessage(deleteError, t)}
            </p>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isDeletingExpense}
              className="h-11 w-full rounded-lg border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              {t("expense.keep")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeletingExpense}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmDelete();
              }}
              className="h-11 w-full gap-2 rounded-lg text-sm font-bold sm:w-auto"
            >
              {isDeletingExpense ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              {isDeletingExpense
                ? t("expense.deleting")
                : t("expense.deleteAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={dateDialogOpen}
        onOpenChange={(nextOpen) => {
          setDateDialogOpen(nextOpen);

          if (!nextOpen) {
            setDateError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("dateRange.title")}</DialogTitle>
            <DialogDescription>{t("dateRange.hint")}</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="revenue-start"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("dateRange.from")}
              </label>
              <Input
                id="revenue-start"
                type="date"
                value={draftStart}
                max={todayKey}
                onChange={(event) => setDraftStart(event.target.value)}
                className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3 text-base"
              />
            </div>

            <div>
              <label
                htmlFor="revenue-end"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("dateRange.to")}
              </label>
              <Input
                id="revenue-end"
                type="date"
                value={draftEnd}
                max={todayKey}
                onChange={(event) => setDraftEnd(event.target.value)}
                className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3 text-base"
              />
            </div>
          </div>

          {dateError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
            >
              {dateError}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDateDialogOpen(false)}
              className="h-11 w-full rounded-lg border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={applyCustomRange}
              className="h-11 w-full rounded-lg bg-orange-700 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
            >
              {t("dateRange.apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="pointer-events-none fixed inset-x-4 bottom-32 z-40 flex flex-col items-center gap-2 sm:inset-x-auto sm:inset-e-6 sm:bottom-28 sm:items-end">
        {successMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="flex w-full max-w-md items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 font-semibold text-emerald-800 shadow-[0_18px_50px_-20px_rgba(6,78,59,0.45)]"
          >
            <CheckCircle2
              className="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <span>{translateServerMessage(successMessage, t)}</span>
          </div>
        ) : null}
      </div>
    </article>
  );
}
