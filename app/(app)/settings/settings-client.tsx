"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Languages,
  Loader2,
  LogOut,
  Printer,
  RefreshCw,
  Save,
  Smartphone,
  Store,
  Ticket,
} from "lucide-react";

import { LanguageToggle } from "@/components/language-toggle";
import { LogoutButton } from "@/components/logout-button";
import { useLocalDataStatus } from "@/components/local-data-provider";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { useTranslation } from "@/components/language-provider";
import type { TranslationKey } from "@/lib/i18n";
import { useOnlineStatus } from "@/components/offline-banner";
import { db } from "@/lib/db/local-db";
import { businessDayRange } from "@/lib/db/dates";
import { useFailedSyncItems, usePrintPrefs } from "@/lib/db/hooks";
import {
  DEVICE_CODE_KEY,
  setDeviceCode,
  setPrintPref,
  type PaperWidth,
} from "@/lib/db/prefs";
import {
  dismissSyncQueueItem,
  retrySyncQueueItem,
} from "@/lib/db/sync";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/orders/format";
import { changeOwnerPassword, updateSettings } from "@/lib/settings/actions";

type SettingsClientProps = {
  initialSettings: {
    shopName: string;
    currencySymbol: string;
    tokenPrefix: string;
    dayCutoffTime: string;
  };
};

type Feedback = { tone: "success" | "error"; text: string };

const DEVICE_CODE_PATTERN = /^[A-Za-z]{1,2}$/;

const previewDayFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

function parsePreviewDateKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day));
}

/** "04:00" -> "04:00 AM", "16:30" -> "04:30 PM". */
function formatCutoffTime(cutoff: string) {
  const [hours, minutes] = cutoff.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;

  return `${String(hour12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${period}`;
}

function DeviceCodeSection({
  initialCode,
  tokenPrefix,
}: {
  initialCode: string;
  tokenPrefix: string;
}) {
  const { t } = useTranslation();
  const [deviceCode, setDeviceCodeValue] = useState(initialCode);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const code = deviceCode.trim().toUpperCase();
  const previewToken = code
    ? `${tokenPrefix}${code}12`
    : `${tokenPrefix}12`;

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) {
      return;
    }

    if (code && !DEVICE_CODE_PATTERN.test(code)) {
      setFeedback({
        tone: "error",
        text: t("settings.deviceCodeInvalid"),
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      await setDeviceCode(code || null);
      setDeviceCodeValue(code);
      setFeedback({
        tone: "success",
        text: t("settings.deviceSaved"),
      });
    } catch {
      setFeedback({
        tone: "error",
        text: t("settings.deviceSaveFailed"),
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
          <Smartphone className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-stone-900 sm:text-lg">
            {t("settings.deviceTitle")}
          </h2>
          <p className="text-xs font-semibold text-stone-500 sm:text-sm">
            {t("settings.deviceTitleHint")}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-5 space-y-4">
        <div>
          <label
            htmlFor="device-code"
            className="mb-1.5 block text-sm font-bold text-stone-800"
          >
            {t("settings.deviceCode")}
          </label>
          <Input
            id="device-code"
            value={deviceCode}
            onChange={(event) => setDeviceCodeValue(event.target.value)}
            placeholder={t("settings.deviceCodePlaceholder")}
            maxLength={2}
            autoComplete="off"
            disabled={isSaving}
            className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3.5 text-base"
          />
          <p className="mt-1.5 text-xs leading-5 text-stone-500">
            {t("settings.deviceCodeHint", { example: previewToken })}
          </p>
        </div>

        {feedback ? <FeedbackBanner feedback={feedback} /> : null}

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={isSaving}
            className="h-12 w-full gap-2 rounded-lg bg-orange-700 px-4 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
          >
            {isSaving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="size-4" aria-hidden="true" />
            )}
            {isSaving ? t("settings.saving") : t("settings.deviceSave")}
          </Button>
        </div>
      </form>
    </section>
  );
}

function SyncSection() {
  const { t } = useTranslation();
  const { isOnline, isSyncing, pendingCount, lastSyncedAt, sync } =
    useLocalDataStatus();
  const failedItems = useFailedSyncItems();
  const [busyItemId, setBusyItemId] = useState<number | null>(null);
  const conflictedOrders = useLiveQuery(
    () => db.orders.filter((order) => order.token_conflict).toArray(),
    [],
  );
  const staleSyncItems = useLiveQuery(
    () => db.kv.get("stale_sync_items"),
    [],
  );
  const deviceCodeRow = useLiveQuery(() => db.kv.get(DEVICE_CODE_KEY), []);
  const deviceCode =
    typeof deviceCodeRow?.value === "string" && deviceCodeRow.value.trim()
      ? deviceCodeRow.value
      : null;

  const pendingLabel = t(
    pendingCount === 1 ? "sync.pendingOne" : "sync.pendingMany",
    { count: pendingCount },
  );
  const lastSyncLabel = lastSyncedAt
    ? t("sync.lastSynced", {
        time: lastSyncedAt.toLocaleTimeString("en-PK", {
          hour: "numeric",
          minute: "2-digit",
        }),
      })
    : t("sync.never");

  return (
    <section className="rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
          <RefreshCw className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-stone-900 sm:text-lg">
            {t("settings.syncTitle")}
          </h2>
          <p className="text-xs font-semibold text-stone-500 sm:text-sm">
            {t("settings.syncHint")}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-stone-600">
            {pendingLabel} · {lastSyncLabel}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-stone-500">
            {deviceCode
              ? t("settings.deviceCodeThisDevice", { code: deviceCode })
              : t("settings.deviceCodeNone")}
          </p>
        </div>
        <Button
          type="button"
          onClick={sync}
          disabled={!isOnline || isSyncing}
          className="h-12 w-full gap-2 rounded-lg bg-orange-700 px-4 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
        >
          {isSyncing ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-4" aria-hidden="true" />
          )}
          {isSyncing ? t("settings.syncing") : t("settings.syncNow")}
        </Button>
      </div>

      {conflictedOrders && conflictedOrders.length > 0 ? (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-red-800">
                {t("settings.tokenConflicts", { count: conflictedOrders.length })}
              </p>
              <p className="mt-1 text-xs font-semibold text-red-700">
                {t("settings.tokenConflictsHint")}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {failedItems.length > 0 ? (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-red-800">
                {t("settings.failedSyncItems", { count: failedItems.length })}
              </p>
              <p className="mt-1 text-xs font-semibold text-red-700">
                {t("settings.failedSyncItemsHint")}
              </p>
            </div>
          </div>

          <ul className="mt-3 space-y-2">
            {failedItems.map((item) => (
              <li
                key={item.id}
                className="rounded-lg border border-red-100 bg-white px-3 py-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold tracking-wide text-stone-500 uppercase">
                      {t(`sync.entity.${item.entity}` as TranslationKey)}
                    </p>
                    {item.error_message ? (
                      <p className="mt-0.5 break-words text-xs font-semibold text-red-700">
                        {item.error_message}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        busyItemId !== null || !isOnline || isSyncing
                      }
                      onClick={async () => {
                        if (item.id === undefined || busyItemId !== null) {
                          return;
                        }
                        setBusyItemId(item.id);
                        try {
                          await retrySyncQueueItem(item.id);
                        } finally {
                          setBusyItemId(null);
                        }
                      }}
                      className="h-9 rounded-lg border-red-200 bg-white px-3 text-xs font-bold text-red-700 hover:bg-red-50"
                    >
                      {t("sync.retry")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busyItemId !== null}
                      onClick={async () => {
                        if (item.id === undefined || busyItemId !== null) {
                          return;
                        }
                        setBusyItemId(item.id);
                        try {
                          await dismissSyncQueueItem(item.id);
                        } finally {
                          setBusyItemId(null);
                        }
                      }}
                      className="h-9 rounded-lg border-stone-200 bg-white px-3 text-xs font-bold text-stone-600 hover:bg-stone-50"
                    >
                      {t("sync.dismiss")}
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {staleSyncItems?.value && Array.isArray(staleSyncItems.value) && staleSyncItems.value.length > 0 ? (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-amber-800">
                {t("settings.staleSyncItems", { count: staleSyncItems.value.length })}
              </p>
              <p className="mt-1 text-xs font-semibold text-amber-700">
                {t("settings.staleSyncItemsHint")}
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

const PAPER_WIDTHS: PaperWidth[] = ["58mm", "80mm"];

function PrintToggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-orange-100 bg-orange-50/40 px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-sm font-bold text-stone-800">{label}</p>
        {hint ? (
          <p className="mt-0.5 text-xs leading-5 text-stone-500">{hint}</p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-8 w-14 shrink-0 rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:outline-none ${
          checked ? "bg-orange-600" : "bg-stone-300"
        }`}
      >
        <span
          className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${
            checked ? "inset-s-7" : "inset-s-1"
          }`}
        />
      </button>
    </div>
  );
}

function PrintSection() {
  const { t } = useTranslation();
  const prefs = usePrintPrefs();

  return (
    <section className="rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
          <Printer className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-stone-900 sm:text-lg">
            {t("settings.printTitle")}
          </h2>
          <p className="text-xs font-semibold text-stone-500 sm:text-sm">
            {t("settings.printHint")}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <PrintToggle
          label={t("settings.autoPrint")}
          hint={t("settings.autoPrintHint")}
          checked={prefs.autoPrint}
          onChange={(next) => void setPrintPref("autoPrint", next)}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-orange-100 bg-orange-50/40 px-3.5 py-3">
            <input
              type="checkbox"
              checked={prefs.customerCopy}
              onChange={(event) =>
                void setPrintPref("customerCopy", event.target.checked)
              }
              className="size-5 shrink-0 accent-orange-600"
            />
            <span className="text-sm font-bold text-stone-800">
              {t("print.customerCopy")}
            </span>
          </label>
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-orange-100 bg-orange-50/40 px-3.5 py-3">
            <input
              type="checkbox"
              checked={prefs.packingCopy}
              onChange={(event) =>
                void setPrintPref("packingCopy", event.target.checked)
              }
              className="size-5 shrink-0 accent-orange-600"
            />
            <span className="text-sm font-bold text-stone-800">
              {t("print.packingCopy")}
            </span>
          </label>
        </div>

        <div>
          <p className="text-sm font-bold text-stone-800">
            {t("settings.paperWidth")}
          </p>
          <div
            role="group"
            aria-label={t("settings.paperWidth")}
            className="mt-2 grid grid-cols-2 gap-2"
          >
            {PAPER_WIDTHS.map((width) => {
              const active = prefs.paperWidth === width;
              return (
                <button
                  key={width}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void setPrintPref("paperWidth", width)}
                  className={`h-12 rounded-lg border px-3 text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:outline-none ${
                    active
                      ? "border-orange-600 bg-orange-600 text-white shadow-lg shadow-orange-600/20"
                      : "border-stone-200 bg-white text-stone-600 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"
                  }`}
                >
                  {width}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-xs leading-5 text-stone-500">
          {t("settings.printDeviceNote")}
        </p>
      </div>
    </section>
  );
}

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
  const { t } = useTranslation();
  const isOnline = useOnlineStatus();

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

  // null (not undefined) marks "loaded, no code saved" so the card renders.
  const deviceCodeRow = useLiveQuery(
    () => db.kv.get(DEVICE_CODE_KEY).then((row) => row ?? null),
    [],
  );
  const deviceCodeValue =
    typeof deviceCodeRow?.value === "string" ? deviceCodeRow.value : "";

  const displayCurrency = shopForm.currencySymbol.trim() || "Rs";
  const previewToken = `${shopForm.tokenPrefix}12`;

  const cutoffChanged =
    shopForm.dayCutoffTime !== initialSettings.dayCutoffTime;
  const cutoffPreview = useMemo(() => {
    const { startKey, endKey } = businessDayRange(
      new Date(),
      shopForm.dayCutoffTime,
    );
    const time = formatCutoffTime(shopForm.dayCutoffTime);

    return t("settings.businessDayWindow", {
      start: `${previewDayFormatter.format(parsePreviewDateKey(startKey))} ${time}`,
      end: `${previewDayFormatter.format(parsePreviewDateKey(endKey))} ${time}`,
    });
  }, [shopForm.dayCutoffTime, t]);

  async function handleSaveShop(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSavingShop) {
      return;
    }

    if (!isOnline) {
      setShopFeedback({
        tone: "error",
        text: t("sync.internetRequired"),
      });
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
        dayCutoffTime: result.settings.day_cutoff_time,
      });

      // The shell reads settings from the cache, so keep it current now.
      void db.settings.put(result.settings).catch(() => {});

      setShopFeedback({
        tone: "success",
        text: translateServerMessage(result.message, t),
      });
    } else {
      setShopFeedback({
        tone: "error",
        text: translateServerMessage(result.message, t),
      });
    }
  }

  async function handleSavePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSavingPassword) {
      return;
    }

    if (!isOnline) {
      setPasswordFeedback({
        tone: "error",
        text: t("sync.internetRequired"),
      });
      return;
    }

    if (!passwords.current) {
      setPasswordFeedback({
        tone: "error",
        text: t("settings.currentPasswordRequired"),
      });
      return;
    }

    if (passwords.next.length < 8) {
      setPasswordFeedback({
        tone: "error",
        text: t("settings.passwordTooShort"),
      });
      return;
    }

    if (passwords.next !== passwords.confirm) {
      setPasswordFeedback({
        tone: "error",
        text: t("settings.passwordMismatch"),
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
      setPasswordFeedback({
        tone: "success",
        text: translateServerMessage(result.message, t),
      });
    } else {
      setPasswordFeedback({
        tone: "error",
        text: translateServerMessage(result.message, t),
      });
    }
  }

  return (
    <article className="mx-auto w-full max-w-4xl">
      <header>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
          <span className="size-1.5 rounded-full bg-orange-500" />
          {t("settings.badge")}
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
          {t("settings.title")}
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
          {t("settings.subtitle")}
        </p>
      </header>

      <div className="mt-6 space-y-4">
        {/* Shop details */}
        <section className="rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
              <Store className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                {t("settings.shopDetails")}
              </h2>
              <p className="text-xs font-semibold text-stone-500 sm:text-sm">
                {t("settings.shopDetailsHint")}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveShop} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="shop-name"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("settings.shopName")}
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
                className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3.5 text-base"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="currency-symbol"
                  className="mb-1.5 block text-sm font-bold text-stone-800"
                >
                  {t("settings.currencySymbol")}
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
                  className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3.5 text-base"
                />
                <p className="mt-1.5 text-xs leading-5 text-stone-500">
                  {t("settings.currencyHint", {
                    example: `${displayCurrency} 250`,
                  })}
                </p>
              </div>

              <div>
                <label
                  htmlFor="token-prefix"
                  className="mb-1.5 block text-sm font-bold text-stone-800"
                >
                  {t("settings.tokenPrefix")}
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
                  className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3.5 text-base"
                />
                <p className="mt-1.5 text-xs leading-5 text-stone-500">
                  {t("settings.tokenPrefixHint", { example: previewToken })}
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="day-cutoff"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("settings.dayCutoff")}
              </label>
              <Input
                id="day-cutoff"
                type="time"
                value={shopForm.dayCutoffTime}
                onChange={(event) =>
                  setShopForm({
                    ...shopForm,
                    dayCutoffTime: event.target.value,
                  })
                }
                required
                disabled={isSavingShop}
                className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3.5 text-base"
              />
              <p className="mt-1.5 text-xs leading-5 text-stone-500">
                {t("settings.dayCutoffHint")}
              </p>
              <p className="mt-1 text-xs font-semibold text-orange-700">
                {cutoffPreview}
              </p>
              {cutoffChanged ? (
                <p className="mt-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 font-semibold text-amber-900">
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {t("settings.dayCutoffWarning")}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-orange-50 px-3.5 py-2.5 text-sm font-semibold text-orange-900 ring-1 ring-orange-100">
              <Ticket className="size-4 shrink-0" aria-hidden="true" />
              <span>{t("settings.preview")}</span>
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
                className="h-12 w-full gap-2 rounded-lg bg-orange-700 px-4 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
              >
                {isSavingShop ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                {isSavingShop
                  ? t("settings.saving")
                  : t("settings.saveChanges")}
              </Button>
            </div>
          </form>
        </section>

        {/* Language */}
        <section className="rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
              <Languages className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                {t("common.language")}
              </h2>
              <p className="text-xs font-semibold text-stone-500 sm:text-sm">
                {t("settings.languageHint")}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <LanguageToggle full />
          </div>
        </section>

        {/* Device code (saved on this device only) */}
        {deviceCodeRow !== undefined ? (
          <DeviceCodeSection
            initialCode={deviceCodeValue}
            tokenPrefix={shopForm.tokenPrefix}
          />
        ) : null}

        {/* Sync status and manual refresh */}
        <SyncSection />

        {/* Thermal printer preferences (saved on this device only) */}
        <PrintSection />

        {/* Password */}
        <section className="rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
              <KeyRound className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                {t("settings.changePassword")}
              </h2>
              <p className="text-xs font-semibold text-stone-500 sm:text-sm">
                {t("settings.changePasswordHint")}
              </p>
            </div>
          </div>

          <form onSubmit={handleSavePassword} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="mb-1.5 block text-sm font-bold text-stone-800"
              >
                {t("settings.currentPassword")}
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
                className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3.5 text-base"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-sm font-bold text-stone-800"
                >
                  {t("settings.newPassword")}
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
                  className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3.5 text-base"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-sm font-bold text-stone-800"
                >
                  {t("settings.confirmPassword")}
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
                  className="h-12 rounded-lg border-orange-200 bg-orange-50/40 px-3.5 text-base"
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
                className="h-12 w-full gap-2 rounded-lg bg-orange-700 px-4 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
              >
                {isSavingPassword ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="size-4" aria-hidden="true" />
                )}
                {isSavingPassword
                  ? t("settings.updating")
                  : t("settings.updatePassword")}
              </Button>
            </div>
          </form>
        </section>

        {/* Account */}
        <section className="rounded-xl border border-orange-100 bg-white p-4 shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] sm:p-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
              <LogOut className="size-5 rtl:-scale-x-100" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                {t("settings.account")}
              </h2>
              <p className="text-xs font-semibold text-stone-500 sm:text-sm">
                {t("settings.accountHint")}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <LogoutButton />
          </div>
        </section>
      </div>

    </article>
  );
}
