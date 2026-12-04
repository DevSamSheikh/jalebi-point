"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  DollarSign,
  Loader2,
  PackageOpen,
  Plus,
  Pencil,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts";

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
import { formatMoney } from "@/lib/orders/format";
import { getRevenueData, type TimePeriod } from "@/lib/revenue/actions";
import type { Expense } from "@/lib/supabase/database.types";

type RevenueClientProps = {
  initialPeriod: TimePeriod;
  initialData: Awaited<ReturnType<typeof getRevenueData>>;
};

const EXPENSE_CATEGORIES = ["Ingredients", "Gas", "Staff", "Other"] as const;

export function RevenueClient({
  initialPeriod,
  initialData,
}: RevenueClientProps) {
  const [period, setPeriod] = useState<TimePeriod>(initialPeriod);
  const [data, setData] = useState(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenseForm, setExpenseForm] = useState({
    title: "",
    amount: "",
    category: "Ingredients",
    expenseDate: new Date().toISOString().split("T")[0],
  });
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!successMessage) {
      return;
    }

    const timer = window.setTimeout(() => setSuccessMessage(null), 4000);

    return () => window.clearTimeout(timer);
  }, [successMessage]);

  async function refreshData() {
    setIsLoading(true);
    const newData = await getRevenueData(period);
    setData(newData);
    setIsLoading(false);
  }

  function handlePeriodChange(newPeriod: TimePeriod) {
    setPeriod(newPeriod);
    refreshData();
  }

  function openAddExpenseDialog() {
    setEditingExpense(null);
    setExpenseForm({
      title: "",
      amount: "",
      category: "Ingredients",
      expenseDate: new Date().toISOString().split("T")[0],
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

    setIsSavingExpense(true);
    setExpenseError(null);

    const result = editingExpense
      ? await updateExpense(
          editingExpense.id,
          expenseForm.title,
          Number(expenseForm.amount),
          expenseForm.category,
          expenseForm.expenseDate,
        )
      : await createExpense(
          expenseForm.title,
          Number(expenseForm.amount),
          expenseForm.category,
          expenseForm.expenseDate,
        );

    setIsSavingExpense(false);

    if (result.ok) {
      closeExpenseDialog();
      setSuccessMessage(
        editingExpense
          ? "Expense updated successfully."
          : "Expense added successfully.",
      );
      refreshData();
    } else {
      setExpenseError(result.message);
    }
  }

  async function handleDeleteExpense(id: number) {
    if (!confirm("Are you sure you want to delete this expense?")) {
      return;
    }

    const result = await deleteExpense(id);

    if (result.ok) {
      setSuccessMessage("Expense deleted successfully.");
      refreshData();
    } else {
      setExpenseError(result.message);
    }
  }

  const { metrics, dailySales, topProducts, expenses } = data;

  return (
    <article className="mx-auto w-full max-w-7xl">
      <header className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            <span className="size-1.5 rounded-full bg-orange-500" />
            Analytics
          </span>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
            Revenue
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
            Track sales, expenses, and profit across different time periods.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={refreshData}
            disabled={isLoading}
            className="h-11 gap-2 rounded-xl border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50"
          >
            <RefreshCw
              className={`size-4 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>
      </header>

      {/* Time Period Toggle */}
      <div className="mb-6 flex gap-2 rounded-xl bg-orange-100/70 p-1">
        {(["today", "week", "month"] as TimePeriod[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => handlePeriodChange(p)}
            className={`min-h-10 flex-1 rounded-lg text-sm font-bold transition-colors ${
              period === p
                ? "bg-white text-orange-800 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            {p === "today" ? "Today" : p === "week" ? "This Week" : "This Month"}
          </button>
        ))}
      </div>

      {/* Summary Cards */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)]">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
              <DollarSign className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold text-stone-500 uppercase">
                Today&apos;s Sales
              </p>
              <p className="text-2xl font-extrabold text-stone-900">
                {formatMoney(metrics.totalSales)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)]">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
              <PackageOpen className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold text-stone-500 uppercase">
                Total Orders
              </p>
              <p className="text-2xl font-extrabold text-stone-900">
                {metrics.totalOrders}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)]">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <TrendingDown className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold text-stone-500 uppercase">
                Total Expenses
              </p>
              <p className="text-2xl font-extrabold text-stone-900">
                {formatMoney(metrics.totalExpenses)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)]">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <TrendingUp className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold text-stone-500 uppercase">
                Net Profit
              </p>
              <p
                className={`text-2xl font-extrabold ${
                  metrics.netProfit >= 0 ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {formatMoney(metrics.netProfit)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Daily Sales Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-orange-100 bg-white p-6 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)]">
          <h2 className="mb-4 text-lg font-bold text-stone-900">
            Daily Sales
          </h2>
          {dailySales.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm font-semibold text-stone-500">
              No sales data for this period
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={dailySales}>
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) => {
                    const date = new Date(value);
                    return date.toLocaleDateString("en-PK", {
                      month: "short",
                      day: "numeric",
                    });
                  }}
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) => `Rs ${value}`}
                />
                <Bar
                  dataKey="sales"
                  fill="#c2410c"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Top Selling Products */}
        <div className="rounded-2xl border border-orange-100 bg-white p-6 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)]">
          <h2 className="mb-4 text-lg font-bold text-stone-900">
            Top Selling Products
          </h2>
          {topProducts.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm font-semibold text-stone-500">
              No sales data for this period
            </div>
          ) : (
            <div className="space-y-3">
              {topProducts.map((product, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between rounded-xl bg-orange-50/40 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900">
                      {product.productName}
                    </p>
                    <p className="text-xs font-semibold text-stone-500">
                      {product.quantitySold} sold
                    </p>
                  </div>
                  <span className="text-lg font-extrabold text-orange-700">
                    #{index + 1}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Expenses Section */}
      <div className="mt-6 rounded-2xl border border-orange-100 bg-white p-6 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900">Expenses</h2>
          <Button
            type="button"
            onClick={openAddExpenseDialog}
            className="h-10 gap-2 rounded-xl bg-orange-700 px-4 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add Expense
          </Button>
        </div>

        {expenses.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-sm font-semibold text-stone-500">
            No expenses for this period
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {expenses.map((expense) => (
              <div
                key={expense.id}
                className="flex items-center justify-between rounded-xl border border-orange-100 bg-orange-50/40 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-stone-900">
                    {expense.title}
                  </p>
                  <p className="text-xs font-semibold text-stone-500">
                    {expense.category} · {expense.expense_date}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-sm font-bold text-orange-700">
                    {formatMoney(expense.amount)}
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditExpenseDialog(expense)}
                      className="h-8 w-8 gap-0 p-0 text-stone-500 hover:bg-orange-100 hover:text-orange-700"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteExpense(expense.id)}
                      className="h-8 w-8 gap-0 p-0 text-stone-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Expense Dialog */}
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
                inputMode="decimal"
                min="0"
                step="0.01"
                value={expenseForm.amount}
                onChange={(e) =>
                  setExpenseForm({ ...expenseForm, amount: e.target.value })
                }
                placeholder="0.00"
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
              ) : (
                editingExpense
                  ? "Save Changes"
                  : "Add Expense"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Success/Error Messages */}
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

        {expenseError && !expenseDialogOpen ? (
          <div
            role="alert"
            aria-live="polite"
            className="flex w-full max-w-md items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800 shadow-[0_18px_50px_-20px_rgba(127,29,29,0.45)]"
          >
            <AlertCircle
              className="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <span>{expenseError}</span>
          </div>
        ) : null}
      </div>
    </article>
  );
}
