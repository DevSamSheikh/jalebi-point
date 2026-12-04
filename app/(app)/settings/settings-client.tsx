"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Loader2,
  Save,
  Store,
  Ticket,
} from "lucide-react";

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
import { formatMoney } from "@/lib/orders/format";
import {
  changeOwnerPassword,
  getDailyClosing,
  updateSettings,
  type DailyClosingSummary,
} from "@/lib/settings/actions";

type SettingsClientProps = {
  initialSettings: {
    shopName: string;
    currencySymbol: string;
    tokenPrefix: string;
  };
};

type Feedback = { tone: "success" | "error"; text: string };

const todayLabelFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function FeedbackBanner({ feedback }: { feedback: Feedback }) {
  const isSuccess = feedback.tone === "success";

  return (
    <div
      role={isSuccess ? "status" : "alert"}
      aria-live="polite"
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm leading-6 font-semibold ${
        isSuccess
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-red-200 bg-red-50 text-red-800"
      }`}
    >
      {isSuccess ? (
        <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      ) : (
        <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      )}
      <span>{feedback.text}</span>
    </div>
  );
}

export function SettingsClient({ initialSettings }: SettingsClientProps) {
  const router = useRouter();

  const [shopForm, setShopForm] = useState(initialSettings);
  const [isSavingShop, setIsSavingShop] = useState(false);
  const [shopFeedback, setShopFeedback] = useState<Feedback | null>(null);

  const [passwords, setPasswords] = useState({
    current: "",
    next: "",
    confirm: "",
  });
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] =
    useState<Feedback | null>(null);

  const [closingOpen, setClosingOpen] = useState(false);
  const [closing, setClosing] = useState<DailyClosingSummary | null>(null);
  const [isLoadingClosing, setIsLoadingClosing] = useState(false);
  const [closingError, setClosingError] = useState<string | null>(null);

  const displayCurrency = shopForm.currencySymbol.trim() || "Rs";
  const previewToken = `${shopForm.tokenPrefix}12`;

  async function handleSaveShop(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSavingShop) {
      return;
    }

    setIsSavingShop(true);
    setShopFeedback(null);

    const result = await updateSettings(shopForm);

    setIsSavingShop(false);

    if (result.ok) {
      setShopForm({
        shopName: result.settings.shop_name,
        currencySymbol: result.settings.currency_symbol,
        tokenPrefix: result.settings.token_prefix,
      });
      setShopFeedback({ tone: "success", text: result.message });
      router.refresh();
    } else {
      setShopFeedback({ tone: "error", text: result.message });
    }
  }

  async function handleSavePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSavingPassword) {
      return;
    }

    if (!passwords.current) {
      setPasswordFeedback({
        tone: "error",
        text: "Enter your current password.",
      });
      return;
    }

    if (passwords.next.length < 8) {
      setPasswordFeedback({
        tone: "error",
        text: "New password must be at least 8 characters.",
      });
      return;
    }

    if (passwords.next !== passwords.confirm) {
      setPasswordFeedback({
        tone: "error",
        text: "The new passwords do not match.",
      });
      return;
    }

    setIsSavingPassword(true);
    setPasswordFeedback(null);

    const result = await changeOwnerPassword(
      passwords.current,
      passwords.next,
    );

    setIsSavingPassword(false);

    if (result.ok) {
      setPasswords({ current: "", next: "", confirm: "" });
      setPasswordFeedback({ tone: "success", text: result.message });
    } else {
      setPasswordFeedback({ tone: "error", text: result.message });
    }
  }

  async function openDailyClosing() {
    setClosingOpen(true);
    setClosing(null);
    setClosingError(null);
    setIsLoadingClosing(true);

    try {
      const summary = await getDailyClosing();
      setClosing(summary);
    } catch {
      setClosingError("Could not load today's numbers. Please try again.");
    } finally {
      setIsLoadingClosing(false);
    }
  }

  return (
    <article className="mx-auto w-full max-w-4xl">
      <header>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
          <span className="size-1.5 rounded-full bg-orange-500" />
          Shop settings
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
          Settings
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
          Shop details, daily closing, and the owner password.
        </p>
      </header>

      <div className="mt-6 space-y-4">
        {/* Shop details */}
        <section className="rounded-2xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
              <Store className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Shop details
              </h2>
              <p className="text-xs font-semibold text-stone-500 sm:text-sm">
                Shown in the top bar and on printed receipts.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveShop} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="shop-name"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                Shop name
              </label>
              <Input
                id="shop-name"
                value={shopForm.shopName}
                onChange={(event) =>
                  setShopForm({ ...shopForm, shopName: event.target.value })
                }
                placeholder="Jalebi Point"
                required
                maxLength={60}
                autoComplete="off"
                disabled={isSavingShop}
                className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3.5 text-base"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="currency-symbol"
                  className="mb-1.5 block text-sm font-bold text-stone-800"
                >
                  Currency symbol
                </label>
                <Input
                  id="currency-symbol"
                  value={shopForm.currencySymbol}
                  onChange={(event) =>
                    setShopForm({
                      ...shopForm,
                      currencySymbol: event.target.value,
                    })
                  }
                  placeholder="Rs"
                  required
                  maxLength={5}
                  autoComplete="off"
                  disabled={isSavingShop}
                  className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3.5 text-base"
                />
                <p className="mt-1.5 text-xs leading-5 text-stone-500">
                  Used before every amount, for example{" "}
                  {displayCurrency} 250.
                </p>
              </div>

              <div>
                <label
                  htmlFor="token-prefix"
                  className="mb-1.5 block text-sm font-bold text-stone-800"
                >
                  Token prefix
                </label>
                <Input
                  id="token-prefix"
                  value={shopForm.tokenPrefix}
                  onChange={(event) =>
                    setShopForm({
                      ...shopForm,
                      tokenPrefix: event.target.value,
                    })
                  }
                  placeholder="J-"
                  maxLength={6}
                  autoComplete="off"
                  disabled={isSavingShop}
                  className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3.5 text-base"
                />
                <p className="mt-1.5 text-xs leading-5 text-stone-500">
                  Prefix for tokens and receipts, for example {previewToken}.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-orange-50 px-3.5 py-2.5 text-sm font-semibold text-orange-900 ring-1 ring-orange-100">
              <Ticket className="size-4 shrink-0" aria-hidden="true" />
              <span>Preview:</span>
              <span className="font-extrabold">{previewToken}</span>
              <span className="text-orange-300" aria-hidden="true">
                ·
              </span>
              <span className="font-extrabold">
                {formatMoney(250, displayCurrency)}
              </span>
            </div>

            {shopFeedback ? (
              <FeedbackBanner feedback={shopFeedback} />
            ) : null}

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={isSavingShop}
                className="h-12 w-full gap-2 rounded-xl bg-orange-700 px-5 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
              >
                {isSavingShop ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                {isSavingShop ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </form>
        </section>

        {/* Daily closing */}
        <section className="rounded-2xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <ClipboardCheck className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                  Daily closing
                </h2>
                <p className="text-xs font-semibold text-stone-500 sm:text-sm">
                  Today&apos;s orders, sales, expenses, and profit.
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={openDailyClosing}
              className="h-12 w-full shrink-0 gap-2 rounded-xl border-2 border-orange-200 bg-white px-5 text-sm font-bold text-orange-700 hover:bg-orange-50 sm:w-auto"
            >
              <ClipboardCheck className="size-4" aria-hidden="true" />
              Daily Closing
            </Button>
          </div>
        </section>

        {/* Password */}
        <section className="rounded-2xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
              <KeyRound className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                Change owner password
              </h2>
              <p className="text-xs font-semibold text-stone-500 sm:text-sm">
                Use at least 8 characters. The current password is required.
              </p>
            </div>
          </div>

          <form onSubmit={handleSavePassword} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                Current password
              </label>
              <Input
                id="current-password"
                type="password"
                value={passwords.current}
                onChange={(event) =>
                  setPasswords({ ...passwords, current: event.target.value })
                }
                autoComplete="current-password"
                required
                disabled={isSavingPassword}
                className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3.5 text-base"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-sm font-bold text-stone-800"
                >
                  New password
                </label>
                <Input
                  id="new-password"
                  type="password"
                  value={passwords.next}
                  onChange={(event) =>
                    setPasswords({ ...passwords, next: event.target.value })
                  }
                  autoComplete="new-password"
                  required
                  minLength={8}
                  disabled={isSavingPassword}
                  className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3.5 text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-sm font-bold text-stone-800"
                >
                  Confirm new password
                </label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={passwords.confirm}
                  onChange={(event) =>
                    setPasswords({ ...passwords, confirm: event.target.value })
                  }
                  autoComplete="new-password"
                  required
                  minLength={8}
                  disabled={isSavingPassword}
                  className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3.5 text-base"
                />
              </div>
            </div>

            {passwordFeedback ? (
              <FeedbackBanner feedback={passwordFeedback} />
            ) : null}

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={isSavingPassword}
                className="h-12 w-full gap-2 rounded-xl bg-orange-700 px-5 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
              >
                {isSavingPassword ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="size-4" aria-hidden="true" />
                )}
                {isSavingPassword ? "Updating..." : "Update password"}
              </Button>
            </div>
          </form>
        </section>
      </div>

      <Dialog open={closingOpen} onOpenChange={setClosingOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Daily closing</DialogTitle>
            <DialogDescription>
              {todayLabelFormatter.format(new Date())} · Asia/Karachi
            </DialogDescription>
          </DialogHeader>

          {isLoadingClosing ? (
            <div className="flex h-40 items-center justify-center gap-2 text-sm font-semibold text-stone-500">
              <Loader2
                className="size-4 animate-spin text-orange-600"
                aria-hidden="true"
              />
              Loading today&apos;s numbers...
            </div>
          ) : closingError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-6 text-red-800"
            >
              {closingError}
            </div>
          ) : closing ? (
            <div className="space-y-3">
              <dl className="divide-y divide-orange-100 rounded-2xl border border-orange-100 bg-orange-50/40 px-4">
                {[
                  { label: "Total orders", value: String(closing.totalOrders) },
                  {
                    label: "Served orders",
                    value: String(closing.servedOrders),
                  },
                  {
                    label: "Cancelled orders",
                    value: String(closing.cancelledOrders),
                  },
                  {
                    label: "Sales",
                    value: formatMoney(closing.totalSales, displayCurrency),
                  },
                  {
                    label: "Expenses",
                    value: formatMoney(closing.totalExpenses, displayCurrency),
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 py-3"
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
                className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 ${
                  closing.netProfit >= 0
                    ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-100"
                    : "bg-red-50 text-red-900 ring-1 ring-red-100"
                }`}
              >
                <span className="text-sm font-bold">Net profit</span>
                <span className="text-lg font-extrabold tabular-nums">
                  {formatMoney(closing.netProfit, displayCurrency)}
                </span>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setClosingOpen(false)}
              className="h-11 w-full rounded-xl border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}
