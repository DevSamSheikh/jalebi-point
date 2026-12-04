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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createExpense,
  deleteExpense,
  updateExpense,
} from "@/lib/expenses/actions";
import {
  formatMoney,
  formatOrderItemQuantity,
  karachiDateKey,
} from "@/lib/orders/format";
import {
  getRevenueData,
  type RevenueData,
  type RevenueRange,
  type TimePeriod,
} from "@/lib/revenue/actions";
import type { Expense } from "@/lib/supabase/database.types";

type RevenueClientProps = {
  initialPeriod: TimePeriod;
  initialData: RevenueData;
};

const EXPENSE_CATEGORIES = ["Ingredients", "Gas", "Staff", "Other"] as const;

const PERIODS: {
  id: TimePeriod;
  label: string;
  mobileLabel: string;
  shortLabel: string;
}[] = [
  { id: "today", label: "Today", mobileLabel: "Today", shortLabel: "today" },
  { id: "week", label: "This Week", mobileLabel: "Week", shortLabel: "this week" },
  {
    id: "month",
    label: "This Month",
    mobileLabel: "Month",
    shortLabel: "this month",
  },
  {
    id: "custom",
    label: "Custom",
    mobileLabel: "Custom",
    shortLabel: "in this range",
  },
];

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
            Sales
          </span>
          <span className="tabular-nums">
            {formatMoney(sales, currencySymbol)}
          </span>
        </p>
        <p className="flex items-center justify-between gap-6 text-sm font-semibold text-stone-600">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-red-400" />
            Expenses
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
}: RevenueClientProps) {
  const { currencySymbol } = useShopSettings();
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
    expenseDate: karachiDateKey(),
  });
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [isDeletingExpense, setIsDeletingExpense] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const requestId = useRef(0);
  const todayKey = useMemo(() => karachiDateKey(), []);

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
      setDateError("Pick both a start and an end date.");
      return;
    }

    if (draftStart > draftEnd) {
      setDateError("The start date must be on or before the end date.");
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
      expenseDate: karachiDateKey(),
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
      setExpenseError("Enter an expense title.");
      return;
    }

    if (
      !expenseForm.amount.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setExpenseError("Enter an amount greater than 0.");
      return;
    }

    if (!expenseForm.expenseDate) {
      setExpenseError("Choose an expense date.");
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
      const wasEditing = editingExpense !== null;

      closeExpenseDialog();
      setSuccessMessage(
        wasEditing
          ? "Expense updated successfully."
          : "Expense added successfully.",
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
      setDeleteTarget(null);
      setSuccessMessage("Expense deleted successfully.");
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
      label: "Sales",
      value: formatMoney(metrics.totalSales, currencySymbol),
      note: periodCopy.shortLabel,
      icon: DollarSign,
      iconClass: "bg-orange-100 text-orange-700",
      valueClass: "text-stone-900",
    },
    {
      label: "Orders",
      value: String(metrics.totalOrders),
      note:
        metrics.totalOrders > 0
          ? `${formatMoney(metrics.averageOrder, currencySymbol)} avg / order`
          : "No orders yet",
      icon: PackageOpen,
      iconClass: "bg-amber-100 text-amber-700",
      valueClass: "text-stone-900",
    },
    {
      label: "Expenses",
      value: formatMoney(metrics.totalExpenses, currencySymbol),
      note:
        expenses.length > 0
          ? `${expenses.length} ${expenses.length === 1 ? "entry" : "entries"}`
          : "No expenses yet",
      icon: TrendingDown,
      iconClass: "bg-red-100 text-red-700",
      valueClass: "text-stone-900",
    },
    {
      label: "Net Profit",
      value: formatMoney(metrics.netProfit, currencySymbol),
      note:
        metrics.totalSales > 0
          ? `${profitMargin}% of sales`
          : "No sales yet",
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
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            <span className="size-1.5 rounded-full bg-orange-500" />
            Analytics
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
            Revenue
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
            Sales, expenses and profit from the counter, in one place.
          </p>
        </div>
      </header>

      <div className="mt-6 flex items-center gap-2">
        <div
          role="group"
          aria-label="Select revenue period"
          className="flex min-w-0 flex-1 gap-1 rounded-2xl border border-orange-100 bg-white p-1 shadow-[0_16px_40px_-34px_rgba(124,45,18,0.5)]"
        >
          {PERIODS.map((option) => {
            const isActive = period === option.id;

            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handlePeriodChange(option.id)}
                className={`h-11 min-w-0 flex-1 rounded-xl px-2 text-[13px] font-bold whitespace-nowrap transition-colors sm:text-sm ${
                  isActive
                    ? "bg-orange-600 text-white shadow-lg shadow-orange-600/25"
                    : "text-stone-600 hover:bg-orange-50 hover:text-orange-700"
                }`}
              >
                <span className="sm:hidden">{option.mobileLabel}</span>
                <span className="hidden sm:inline">{option.label}</span>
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
          aria-label="Refresh revenue data"
          className="size-12 shrink-0 rounded-2xl border-orange-100 bg-white text-stone-600 hover:bg-orange-50 hover:text-orange-700"
        >
          <RefreshCw
            className={`size-4 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </Button>
      </div>

      <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-stone-500">
        <CalendarDays className="size-3.5" aria-hidden="true" />
        <span>{rangeLabel}</span>
        {isLoading ? (
          <span className="text-orange-700">· Updating…</span>
        ) : null}
      </div>

      {/* Summary */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="rounded-2xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-5"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-9 ${card.iconClass}`}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <p className="truncate text-[11px] font-bold tracking-wide text-stone-500 uppercase sm:text-xs">
                  {card.label}
                </p>
              </div>
              <p
                className={`mt-3 text-lg leading-tight font-extrabold tracking-tight break-words tabular-nums sm:text-2xl ${card.valueClass}`}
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
        <section className="rounded-2xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Daily Sales
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-stone-500 sm:text-sm">
                Sales against expenses · {rangeLabel}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold text-stone-600 sm:text-xs">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-orange-600" />
                Sales
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-red-300" />
                Expenses
              </span>
            </div>
          </div>

          {hasChartData ? (
            <div className="mt-4 h-64 w-full sm:h-80">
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
                    name="Sales"
                    fill="#ea580c"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#fca5a5"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-4 flex h-64 flex-col items-center justify-center rounded-xl border-2 border-dashed border-orange-100 bg-orange-50/30 px-4 text-center sm:h-80">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-white text-orange-600 ring-1 ring-orange-100">
                <TrendingUp className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-stone-900">
                Nothing sold {periodCopy.shortLabel}
              </p>
              <p className="mt-1 max-w-xs text-xs leading-5 font-semibold text-stone-500">
                Sales and expenses will appear here once the first token is
                generated.
              </p>
            </div>
          )}
        </section>

        {/* Top products */}
        <section className="rounded-2xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
          <h2 className="text-base font-bold text-stone-900 sm:text-lg">
            Top selling products
          </h2>

          {topProducts.length === 0 ? (
            <div className="mt-4 flex h-56 flex-col items-center justify-center text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-500">
                <PackageOpen className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-stone-900">
                No products sold
              </p>
              <p className="mt-1 max-w-[14rem] text-xs leading-5 font-semibold text-stone-500">
                Your best selling sweets will be ranked here.
              </p>
            </div>
          ) : (
            <ol className="mt-4 space-y-2">
              {topProducts.map((product, index) => (
                <li
                  key={product.productName}
                  className="flex items-center gap-3 rounded-2xl bg-orange-50 px-3 py-3"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-orange-600 shadow-sm ring-1 ring-orange-100">
                    {index === 0 ? (
                      <Trophy className="size-5" aria-hidden="true" />
                    ) : (
                      <span className="text-sm font-extrabold tabular-nums">
                        {index + 1}
                      </span>
                    )}
                  </span>

                  <div className="flex min-w-0 flex-1 items-baseline gap-2">
                    <p className="truncate text-[15px] font-bold text-stone-900">
                      {product.productName}
                    </p>
                    <span className="shrink-0 text-xs font-semibold text-stone-500">
                      {formatOrderItemQuantity(
                        product.quantitySold,
                        product.priceType,
                      )}{" "}
                      sold
                    </span>
                  </div>

                  <p className="shrink-0 text-sm font-extrabold text-stone-900 tabular-nums">
                    {formatMoney(product.revenue, currencySymbol)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Expenses */}
      <section className="mt-4 rounded-2xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-stone-900 sm:text-lg">
              Expenses
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-stone-500 sm:text-sm">
              {expenses.length > 0
                ? `${expenses.length} ${expenses.length === 1 ? "entry" : "entries"} · ${formatMoney(metrics.totalExpenses, currencySymbol)}`
                : `Nothing recorded ${periodCopy.shortLabel}`}
            </p>
          </div>
          <Button
            type="button"
            onClick={openAddExpenseDialog}
            className="h-11 shrink-0 gap-1.5 rounded-xl bg-orange-700 px-3.5 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:px-4"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Add</span>
          </Button>
        </div>

        {expenses.length === 0 ? (
          <div className="mt-4 flex h-32 flex-col items-center justify-center rounded-xl border-2 border-dashed border-orange-100 bg-orange-50/30 px-4 text-center">
            <p className="text-sm font-bold text-stone-900">
              No expenses recorded
            </p>
            <p className="mt-1 text-xs font-semibold text-stone-500">
              Add ingredients, gas or staff costs to see the real profit.
            </p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {expenses.map((expense) => (
              <li
                key={expense.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-100 bg-orange-50/40 p-2.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-orange-700 ring-1 ring-orange-100">
                    <Receipt className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-stone-900">
                      {expense.title}
                    </p>
                    <p className="truncate text-[11px] font-semibold text-stone-500">
                      {expense.category} ·{" "}
                      {formatDayLabel(expense.expense_date)}
                    </p>
                  </div>
                </div>

                <div className="ml-auto flex items-center gap-1">
                  <p className="text-sm font-extrabold text-stone-900 tabular-nums">
                    {formatMoney(expense.amount, currencySymbol)}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => openEditExpenseDialog(expense)}
                    className="rounded-xl text-stone-500 hover:bg-orange-100 hover:text-orange-700"
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                    <span className="sr-only">Edit {expense.title}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(expense);
                    }}
                    className="rounded-xl text-stone-500 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span className="sr-only">Delete {expense.title}</span>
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
              {editingExpense ? "Edit Expense" : "Add Expense"}
            </DialogTitle>
            <DialogDescription>
              {editingExpense
                ? "Update the expense details below."
                : "Enter the expense details below."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="expense-title"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                Title
              </label>
              <Input
                id="expense-title"
                value={expenseForm.title}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, title: e.target.value })
                }
                placeholder="e.g., Sugar purchase"
                required
                className="h-11 rounded-xl border-orange-200 bg-orange-50/40"
              />
            </div>

            <div>
              <label
                htmlFor="expense-amount"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                Amount (Rs)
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
                className="h-11 rounded-xl border-orange-200 bg-orange-50/40"
              />
            </div>

            <div>
              <label
                htmlFor="expense-category"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                Category
              </label>
              <Select
                value={expenseForm.category}
                onValueChange={(value: string) =>
                  setExpenseForm({ ...expenseForm, category: value })
                }
              >
                <SelectTrigger className="h-11 rounded-xl border-orange-200 bg-orange-50/40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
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
                Date
              </label>
              <Input
                id="expense-date"
                type="date"
                value={expenseForm.expenseDate}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, expenseDate: e.target.value })
                }
                className="h-11 rounded-xl border-orange-200 bg-orange-50/40"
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
                <span>{expenseError}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closeExpenseDialog}
              disabled={isSavingExpense}
              className="h-11 w-full rounded-xl border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveExpense}
              disabled={isSavingExpense}
              className="h-11 w-full rounded-xl bg-orange-700 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
            >
              {isSavingExpense ? (
                <>
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                  Saving...
                </>
              ) : editingExpense ? (
                "Save Changes"
              ) : (
                "Add Expense"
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
              Delete “{deleteTarget?.title ?? ""}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes{" "}
              {deleteTarget
                ? formatMoney(deleteTarget.amount, currencySymbol)
                : "this expense"}{" "}
              from your records. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
            >
              {deleteError}
            </p>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isDeletingExpense}
              className="h-11 w-full rounded-xl border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              Keep expense
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeletingExpense}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmDelete();
              }}
              className="h-11 w-full gap-2 rounded-xl text-sm font-bold sm:w-auto"
            >
              {isDeletingExpense ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="size-4" aria-hidden="true" />
              )}
              {isDeletingExpense ? "Deleting..." : "Delete expense"}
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
            <DialogTitle>Custom date range</DialogTitle>
            <DialogDescription>
              Pick the first and last day to include in sales, expenses, and
              profit.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="revenue-start"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                From
              </label>
              <Input
                id="revenue-start"
                type="date"
                value={draftStart}
                max={todayKey}
                onChange={(event) => setDraftStart(event.target.value)}
                className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3 text-base"
              />
            </div>

            <div>
              <label
                htmlFor="revenue-end"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                To
              </label>
              <Input
                id="revenue-end"
                type="date"
                value={draftEnd}
                max={todayKey}
                onChange={(event) => setDraftEnd(event.target.value)}
                className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3 text-base"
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
              className="h-11 w-full rounded-xl border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={applyCustomRange}
              className="h-11 w-full rounded-xl bg-orange-700 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
            >
              Apply range
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="pointer-events-none fixed inset-x-4 bottom-32 z-40 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-28 sm:items-end">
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
            <span>{successMessage}</span>
          </div>
        ) : null}
      </div>
    </article>
  );
}
