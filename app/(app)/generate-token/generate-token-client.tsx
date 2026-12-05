"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronUp,
  PackageOpen,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Ticket,
} from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import {
  formatTokenNumber,
  useShopSettings,
} from "@/components/shop-settings-provider";
import {
  OrderPanel,
  type OrderType,
} from "@/components/token/order-panel";
import { QuantityPicker } from "@/components/token/quantity-picker";
import { Sheet } from "@/components/token/sheet";
import {
  STEP,
  formatMoney,
  lineTotal,
  round3,
  totalItemCount,
  type OrderMode,
  type TokenLine,
} from "@/components/token/cart-utils";
import { Button } from "@/components/ui/button";
import { createLocalOrder } from "@/lib/orders/local";
import { usePrintPrefs } from "@/lib/db/hooks";
import {
  formatOrderDateTime,
  formatReceiptQuantity,
  roundMoney,
} from "@/lib/orders/format";
import type { CompletedOrder } from "@/lib/orders/types";
import { syncNow } from "@/lib/db/sync";
import { translateServerMessage } from "@/lib/i18n/server-messages";
import { productDisplayName } from "@/lib/products/format";
import { playTokenChime, primeTokenSound } from "@/lib/sound";
import type { Product } from "@/lib/supabase/database.types";

type GenerateTokenClientProps = {
  products: Product[];
  tokenPrefix: string;
  shopName: string;
  loadError: string | null;
};

type ViewState = "grid" | "success";

function ProductCard({
  product,
  lineCount,
  onOpen,
}: {
  product: Product;
  lineCount: number;
  onOpen: () => void;
}) {
  const { language, t } = useTranslation();
  const { currencySymbol } = useShopSettings();
  const active = lineCount > 0;
  return (
    <button
      onClick={onOpen}
      className={`relative flex min-h-36 flex-col justify-between rounded-xl border p-4 text-start transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 active:scale-[0.98] ${
        active
          ? "border-orange-500 bg-orange-50 ring-1 ring-orange-500"
          : "border-orange-100 bg-white hover:border-orange-300"
      }`}
    >
      <div className={active ? "pe-16" : ""}>
        <p className="text-lg font-semibold leading-snug">
          {productDisplayName(product, language)}
        </p>
        <p className="mt-0.5 text-sm text-stone-500">
          {product.price_type === "kg" ? t("token.perKg") : t("token.perPlate")}
        </p>
      </div>
      <p className="mt-4 text-2xl font-bold tracking-tight text-stone-900">
        {formatMoney(product.price, currencySymbol)}
      </p>
      {active && (
        <span className="absolute inset-e-3 top-3 rounded-full bg-orange-600 px-2.5 py-1 text-xs font-bold text-white">
          {lineCount}
        </span>
      )}
    </button>
  );
}

export function GenerateTokenClient({
  products,
  tokenPrefix,
  shopName,
  loadError,
}: GenerateTokenClientProps) {
  const { language, t } = useTranslation();
  const { currencySymbol } = useShopSettings();
  const printPrefs = usePrintPrefs();
  const [view, setView] = useState<ViewState>("grid");
  const [lines, setLines] = useState<TokenLine[]>([]);
  const [pickerId, setPickerId] = useState<{ product: Product; lineId: string | null } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderType, setOrderType] = useState<OrderType>("takeaway");
  const [isSaving, setIsSaving] = useState(false);
  // Ref guard: two taps in the same tick both see isSaving === false before
  // React re-renders, so the state check alone cannot stop a double submit.
  const isSavingRef = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<CompletedOrder | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  const activeProducts = useMemo(
    () => products.filter((product) => product.is_active),
    [products],
  );

  const totalAmount = lines.reduce(
    (sum, line) => sum + lineTotal(line),
    0,
  );

  const qtyOf = (lineId: string) => {
    const line = lines.find((l) => l.id === lineId);
    return line ? line.quantity : 0;
  };

  const lineCountOf = (productId: Product["id"]) =>
    lines.filter((l) => l.product.id === productId).length;

  const setQty = (
    product: Product,
    weightGrams: number,
    amount: number,
    mode: OrderMode,
    plateQty = 1,
  ) => {
    // Generate unique ID for weight/amount modes to avoid merging
    let uniqueId: string;
    if (mode === "weight") {
      uniqueId = `${product.id}-weight-${round3(weightGrams)}`;
    } else if (mode === "amount") {
      uniqueId = `${product.id}-amount-${round3(amount)}`;
    } else {
      uniqueId = `${product.id}-plate`;
    }

    const quantity = mode === "plate" ? plateQty : 1;

    // close the drawer when the last item is removed
    if (weightGrams <= 0 && mode !== "plate" && lines.length === 1 && lines[0].id === uniqueId) {
      setCartOpen(false);
    }
    setLines((prev) => {
      const existing = prev.find((l) => l.id === uniqueId);
      if (!existing) {
        return [
          ...prev,
          { id: uniqueId, product, mode, weightGrams: round3(weightGrams), amount, quantity },
        ];
      }
      if (mode === "plate") {
        // plate selections merge: add the new count to the existing line
        return prev.map((l) =>
          l.id === uniqueId ? { ...l, quantity: l.quantity + plateQty } : l,
        );
      }
      // identical weight/amount selection added again: one more pack
      return prev.map((l) =>
        l.id === uniqueId ? { ...l, quantity: l.quantity + 1 } : l,
      );
    });
  };

  const step = (lineId: string, dir: 1 | -1) => {
    const line = lines.find((l) => l.id === lineId);
    if (!line) return;
    const stepSize = line.mode === "plate" ? STEP[line.product.price_type] : 1;
    const newQty = line.quantity + dir * stepSize;
    if (newQty <= 0) {
      setLines((prev) => prev.filter((l) => l.id !== lineId));
      return;
    }
    setLines((prev) =>
      prev.map((l) => (l.id === lineId ? { ...l, quantity: newQty } : l)),
    );
  };

  const closePicker = useCallback(() => setPickerId(null), []);
  const closeCart = useCallback(() => setCartOpen(false), []);
  const picked = pickerId;

  async function handleGenerateToken() {
    if (lines.length === 0 || isSaving || isSavingRef.current) {
      return;
    }

    isSavingRef.current = true;
    primeTokenSound();
    setIsSaving(true);
    setSaveError(null);

    const items = lines.map((line) => {
      // Convert to order format: quantity is always 1 for weight/amount modes
      const quantity = line.mode === "plate" ? line.quantity : 1;
      // For kg products, quantity should be the weight in kg
      const finalQuantity = line.product.price_type === "kg"
        ? (line.mode === "weight"
            ? (line.weightGrams / 1000) * line.quantity
            : line.amount > 0
              ? (line.amount * line.quantity) / line.product.price
              : 0)
        : quantity;

      return {
        product_name: line.product.name,
        price_type: line.product.price_type,
        unit_price: roundMoney(line.product.price),
        quantity: round3(finalQuantity),
      };
    });

    const result = await createLocalOrder(items, orderType);

    isSavingRef.current = false;
    setIsSaving(false);

    if (result.ok) {
      void syncNow();
      setCompletedOrder({
        tokenNumber: result.order.token_number,
        deviceCode: result.order.device_code,
        createdAt: result.order.created_at,
        totalAmount: result.order.total_amount,
        orderType: orderType,
        lines: lines.map((line) => ({
          name: line.product.name,
          nameUr: line.product.name_ur,
          priceType: line.product.price_type,
          mode: line.mode,
          unitPrice: line.product.price,
          quantity: line.quantity,
          weightGrams: line.weightGrams,
          amount: line.amount,
          lineTotal: lineTotal(line),
        })),
      });

      playTokenChime();
      setView("success");
      setLines([]);
      setCartOpen(false);
    } else {
      setSaveError(result.message);
    }
  }

  function handleNewOrder() {
    setView("grid");
    setCompletedOrder(null);
    setLines([]);
    setSaveError(null);
  }

  function handlePrint() {
    window.print();
  }

  useEffect(() => {
    if (
      view === "success" &&
      completedOrder &&
      printPrefs.autoPrint &&
      (printPrefs.customerCopy || printPrefs.packingCopy)
    ) {
      // Auto-print after a short delay to ensure the UI is rendered
      const timer = setTimeout(() => {
        window.print();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [view, completedOrder, printPrefs.autoPrint, printPrefs.customerCopy, printPrefs.packingCopy]);

  if (loadError) {
    return (
      <article className="mx-auto w-full max-w-7xl">
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-8 text-center sm:px-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-lg bg-red-100 text-red-700">
            <AlertCircle className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-stone-900">
            {t("token.loadError")}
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
            {t("token.tryAgain")}
          </Button>
        </div>
      </article>
    );
  }

  if (view === "success" && completedOrder) {
    const tokenLabel = formatTokenNumber(
      tokenPrefix,
      completedOrder.tokenNumber,
      completedOrder.deviceCode,
    );

    // When both copies are switched off, still print the customer copy so a
    // print job never comes out blank.
    const showCustomerCopy =
      printPrefs.customerCopy ||
      (!printPrefs.customerCopy && !printPrefs.packingCopy);
    const showPackingCopy = printPrefs.packingCopy;

    return (
      <>
        <article className="mx-auto w-full max-w-md">
          <div className="rounded-xl border-2 border-orange-200 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(124,45,18,0.38)] sm:p-8">
            <header className="text-center">
              <span className="inline-flex size-16 items-center justify-center rounded-xl bg-orange-100 text-orange-700 ring-1 ring-orange-200">
                <Receipt className="size-8" aria-hidden="true" />
              </span>
              <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-stone-900">
                {tokenLabel}
              </h1>
              <p className="mt-2 text-sm font-semibold text-stone-500">
                {formatOrderDateTime(completedOrder.createdAt)}
              </p>
            </header>

            <div className="mt-6 space-y-3">
              {completedOrder.lines.map((line, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between border-b border-orange-100 pb-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="text-base font-bold text-stone-900">
                      {language === "ur" && line.nameUr
                        ? line.nameUr
                        : line.name}
                    </p>
                    <p className="text-sm font-semibold text-stone-500">
                      {formatReceiptQuantity(line.quantity, line.priceType, line.mode, line.weightGrams, line.amount, currencySymbol)}
                    </p>
                  </div>
                  <p className="text-base font-bold text-orange-700">
                    {formatMoney(line.lineTotal, currencySymbol)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-between rounded-xl bg-orange-50 px-4 py-3">
              <span className="text-sm font-bold text-stone-800">
                {t("token.total")}
              </span>
              <span className="text-lg font-extrabold text-orange-700">
                {formatMoney(completedOrder.totalAmount, currencySymbol)}
              </span>
            </div>

            <p className="mt-4 text-center text-xs font-semibold text-stone-500">
              {t("token.thanks")}
            </p>

            <div className="mt-5 flex gap-3">
              <Button
                type="button"
                onClick={handlePrint}
                className="h-12 flex-1 gap-2 rounded-lg border-2 border-orange-200 bg-white px-4 text-base font-bold text-orange-700 hover:bg-orange-50"
              >
                <Printer className="size-5" aria-hidden="true" />
                <span className="hidden sm:inline">{t("token.printAgain")}</span>
              </Button>
              <Button
                type="button"
                onClick={handleNewOrder}
                className="h-12 flex-1 gap-2 rounded-lg bg-orange-700 px-4 text-base font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800"
              >
                <Plus className="size-5" aria-hidden="true" />
                {t("token.newOrder")}
              </Button>
            </div>

            <p className="mt-5 border-t border-dashed border-stone-200 pt-4 text-center text-[10px] font-semibold tracking-wide text-stone-400">
              Created by Hassam Sheikh - 03156763080
            </p>
          </div>
        </article>

        {/* Thermal Printer Receipt - Hidden on screen, visible in print */}
        <div
          ref={printRef}
          className="thermal-receipt"
          lang={language}
          data-paper={printPrefs.paperWidth}
        >
          {/* Customer Copy */}
          {showCustomerCopy ? (
          <div
            className="receipt-page"
            dir={language === "ur" ? "rtl" : "ltr"}
          >
            <header className="text-center">
              <h2 className="text-base font-bold tracking-[0.12em] uppercase">
                {shopName}
              </h2>
              <p className="mt-0.5 text-[10px] font-bold tracking-[0.2em] uppercase">
                {t("print.customerCopy")}
              </p>
            </header>

            <div className="mt-3 border-y border-dashed border-black py-2 text-center">
              <p className="text-[10px] font-bold tracking-[0.2em] uppercase">
                {t("print.token")}
              </p>
              <p className="text-4xl leading-tight font-bold">
                {tokenLabel}
              </p>
              <p className="mt-1 text-[10px]">
                {formatOrderDateTime(completedOrder.createdAt)}
              </p>
              <p className="text-[10px] uppercase">
                {t(
                  completedOrder.lines.length === 1
                    ? "print.itemOne"
                    : "print.itemMany",
                  { count: completedOrder.lines.length },
                )}
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase">
                {completedOrder.orderType === "dine-in" ? t("order.dineIn") : t("order.takeaway")}
              </p>
            </div>

            <div className="mt-1 divide-y divide-dashed">
              {completedOrder.lines.map((line, index) => (
                <div key={index} className="py-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 flex-1 text-[11px] font-bold">
                      {language === "ur" && line.nameUr
                        ? line.nameUr
                        : line.name}
                    </span>
                    <span className="shrink-0 text-[11px] font-bold tabular-nums">
                      {formatMoney(line.lineTotal, currencySymbol)}
                    </span>
                  </div>
                  <p className="text-[10px] leading-4">
                    {formatReceiptQuantity(line.quantity, line.priceType, line.mode, line.weightGrams, line.amount, currencySymbol)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-1 border-t border-dashed border-black pt-2">
              <div className="flex items-baseline justify-between text-sm font-bold">
                <span className="tracking-widest uppercase">
                  {t("order.total")}
                </span>
                <span className="tabular-nums">
                  {formatMoney(completedOrder.totalAmount, currencySymbol)}
                </span>
              </div>
            </div>

            <p className="mt-2 text-center text-sm font-bold tracking-[0.18em]">
              {t("print.paid")}
            </p>
            <p className="mt-1 text-center text-[10px]">
              {t("print.thanks")}
            </p>

            <footer className="mt-3 border-t border-dashed border-black pt-2 text-center">
              <p className="text-[10px] font-bold tracking-[0.15em] uppercase">
                {t("print.customerCopy")}
              </p>
              <p className="mt-1 text-[10px] leading-4">
                Created by Hassam Sheikh - 03156763080
              </p>
            </footer>
          </div>
          ) : null}

          {/* Packing Copy */}
          {showPackingCopy ? (
          <div
            className="receipt-page"
            dir={language === "ur" ? "rtl" : "ltr"}
          >
            <header className="text-center">
              <h2 className="text-base font-bold tracking-[0.12em] uppercase">
                {shopName}
              </h2>
              <p className="mt-0.5 text-[10px] font-bold tracking-[0.2em] uppercase">
                {t("print.packingCopy")}
              </p>
            </header>

            <div className="mt-3 border-y border-dashed border-black py-2 text-center">
              <p className="text-[10px] font-bold tracking-[0.2em] uppercase">
                {t("print.token")}
              </p>
              <p className="text-5xl leading-tight font-bold">
                {tokenLabel}
              </p>
              <p className="mt-1 text-[10px]">
                {formatOrderDateTime(completedOrder.createdAt)}
              </p>
              <p className="text-[10px] uppercase">
                {t(
                  completedOrder.lines.length === 1
                    ? "print.itemOne"
                    : "print.itemMany",
                  { count: completedOrder.lines.length },
                )}
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase">
                {completedOrder.orderType === "dine-in" ? t("order.dineIn") : t("order.takeaway")}
              </p>
            </div>

            <div className="mt-1 divide-y divide-dashed">
              {completedOrder.lines.map((line, index) => (
                <div key={index} className="py-1.5">
                  <p className="text-[12px] font-bold">
                    {language === "ur" && line.nameUr ? line.nameUr : line.name}
                  </p>
                  <p className="text-[10px] leading-4">
                    {formatReceiptQuantity(
                      line.quantity,
                      line.priceType,
                      line.mode,
                      line.weightGrams,
                      line.amount,
                      currencySymbol,
                    )}
                  </p>
                </div>
              ))}
            </div>

            <p className="mt-3 border-t border-dashed border-black pt-2 text-center text-[10px] font-bold tracking-[0.12em] uppercase">
              {t("print.checkItems")}
            </p>

            <footer className="mt-3 border-t border-dashed border-black pt-2 text-center">
              <p className="text-[10px] font-bold tracking-[0.15em] uppercase">
                {t("print.packingCopy")}
              </p>
              <p className="mt-1 text-[10px] leading-4">
                Created by Hassam Sheikh - 03156763080
              </p>
            </footer>
          </div>
          ) : null}
        </div>
      </>
    );
  }

  const panel = (inSheet: boolean) => (
    <OrderPanel
      items={lines}
      total={totalAmount}
      busy={isSaving}
      error={saveError}
      inSheet={inSheet}
      orderType={orderType}
      onOrderTypeChange={setOrderType}
      onStep={step}
      onEdit={(lineId) => {
        const line = lines.find((l) => l.id === lineId);
        if (line) {
          setCartOpen(false);
          setPickerId({ product: line.product, lineId });
        }
      }}
      onClear={() => {
        setLines([]);
        setCartOpen(false);
      }}
      onGenerate={handleGenerateToken}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col pb-16 lg:pb-0">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <section>
          <p className="text-sm font-semibold text-orange-600">
            {t("token.badge")}
          </p>
          <h1 className="mt-1 text-4xl font-bold tracking-tight text-stone-900">
            {t("token.title")}
          </h1>
          <p className="mt-2 text-stone-500">{t("token.subtitle")}</p>

          {activeProducts.length === 0 ? (
            <div className="mt-6 rounded-xl border-2 border-dashed border-orange-200 bg-white/70 px-6 py-14 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-xl bg-orange-100 text-orange-700 ring-1 ring-orange-200">
                <PackageOpen className="size-7" aria-hidden="true" />
              </span>
              <h2 className="mt-5 text-xl font-extrabold tracking-tight text-stone-900">
                {t("token.noProducts")}
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-stone-500">
                {t("token.noProductsHint")}
              </p>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
              {activeProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  lineCount={lineCountOf(product.id)}
                  onOpen={() => setPickerId({ product, lineId: null })}
                />
              ))}
            </div>
          )}
        </section>

        {/* desktop: order stays visible beside the products */}
        <aside className="sticky top-24 mt-8 hidden max-h-[calc(100dvh-9rem)] flex-col overflow-hidden rounded-xl border border-orange-100 bg-white shadow-sm lg:flex">
          {panel(false)}
        </aside>
      </div>

      {/* mobile/tablet: order summary drawer, opened from the generate button */}
      <div className="lg:hidden">
        <Sheet open={cartOpen} onClose={closeCart} label={t("order.title")}>
          {panel(true)}
        </Sheet>
      </div>

      {/* quantity picker: bottom sheet on mobile, dialog on desktop */}
      <Sheet open={!!picked} onClose={closePicker} label={t("quantity.sheetLabel")}>
        {picked && (
          <QuantityPicker
            key={picked.product.id}
            product={picked.product}
            initialQty={picked.lineId ? (lines.find((l) => l.id === picked.lineId)?.mode === "plate" ? qtyOf(picked.lineId) : null) : null}
            initialMode={picked.lineId ? lines.find((l) => l.id === picked.lineId)?.mode : undefined}
            initialWeightGrams={picked.lineId ? lines.find((l) => l.id === picked.lineId)?.weightGrams : undefined}
            initialAmount={picked.lineId ? (lines.find((l) => l.id === picked.lineId)?.mode === "amount" ? lines.find((l) => l.id === picked.lineId)?.amount : undefined) : undefined}
            onSubmit={(weightGrams, amount, mode, selectedQty) => {
              if (picked.lineId) {
                const oldLine = lines.find((l) => l.id === picked.lineId);
                if (mode === "plate") {
                  // editing an existing plate line: set the new count
                  setLines((prev) =>
                    prev.map((l) => (l.id === picked.lineId ? { ...l, quantity: selectedQty } : l)),
                  );
                } else {
                  // editing a weight/amount line: keep the pack count,
                  // rebuild the id in case the mode/weight/amount changed
                  const packs = oldLine?.quantity ?? 1;
                  const newId =
                    mode === "weight"
                      ? `${picked.product.id}-weight-${round3(weightGrams)}`
                      : `${picked.product.id}-amount-${round3(amount)}`;
                  setLines((prev) => {
                    const next = prev.filter((l) => l.id !== picked.lineId);
                    const clash = next.find((l) => l.id === newId);
                    if (clash) {
                      return next.map((l) =>
                        l.id === newId ? { ...l, quantity: l.quantity + packs } : l,
                      );
                    }
                    return [
                      ...next,
                      {
                        id: newId,
                        product: picked.product,
                        mode,
                        weightGrams: round3(weightGrams),
                        amount,
                        quantity: packs,
                      },
                    ];
                  });
                }
              } else {
                setQty(picked.product, weightGrams, amount, mode, selectedQty);
              }
              closePicker();
            }}
            onRemove={() => {
              if (picked.lineId) {
                setLines((prev) => prev.filter((l) => l.id !== picked.lineId));
              }
              closePicker();
            }}
            onClose={closePicker}
          />
        )}
      </Sheet>

      {/* generate bar sits above the bottom nav */}
      {lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 px-4 sm:bottom-28 lg:hidden">
          <button
            onClick={() => setCartOpen(true)}
            className="flex h-14 w-full items-center justify-between rounded-xl bg-orange-600 px-5 text-white shadow-lg shadow-orange-600/25 transition active:scale-[0.99]"
          >
            <span className="min-w-0 text-start leading-tight">
              <span className="block text-[11px] text-orange-100">
                {t(
                  totalItemCount(lines) > 1
                    ? "token.itemCountMany"
                    : "token.itemCountOne",
                  { count: totalItemCount(lines) },
                )}
              </span>
              <span className="block text-lg font-bold tracking-tight tabular-nums sm:text-xl">
                {formatMoney(totalAmount, currencySymbol)}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold whitespace-nowrap sm:gap-2 sm:text-base">
              <Ticket className="size-5" />
              {t("token.generate")}
              <ChevronUp className="size-5" />
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
