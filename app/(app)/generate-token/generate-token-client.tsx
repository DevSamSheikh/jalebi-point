"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  PackageOpen,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

import { ProductPickerCard } from "@/components/token/product-picker-card";
import { QuantityDialog } from "@/components/token/quantity-dialog";
import { Button } from "@/components/ui/button";
import { createOrder } from "@/lib/orders/actions";
import { formatMoney, formatOrderDateTime, formatQuantity } from "@/lib/orders/format";
import type { CartLine, CompletedOrder } from "@/lib/orders/types";
import type { Product } from "@/lib/supabase/database.types";

type GenerateTokenClientProps = {
  products: Product[];
  tokenPrefix: string;
  shopName: string;
  loadError: string | null;
};

type ViewState = "grid" | "success";

export function GenerateTokenClient({
  products,
  tokenPrefix,
  shopName,
  loadError,
}: GenerateTokenClientProps) {
  const [view, setView] = useState<ViewState>("grid");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<CompletedOrder | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  const activeProducts = products.filter((product) => product.is_active);
  const totalAmount = cart.reduce(
    (sum, line) => sum + line.product.price * line.quantity,
    0,
  );

  function handleSelectProduct(product: Product) {
    setSelectedProduct(product);
    setEditingLineId(null);
    setSaveError(null);
  }

  function handleEditLine(lineId: string) {
    const line = cart.find((l) => l.id === lineId);
    if (line) {
      setSelectedProduct(line.product);
      setEditingLineId(lineId);
      setSaveError(null);
    }
  }

  function handleRemoveLine(lineId: string) {
    setCart((prev) => prev.filter((line) => line.id !== lineId));
  }

  function handleCloseDialog() {
    setSelectedProduct(null);
    setEditingLineId(null);
  }

  function handleConfirmQuantity(quantity: number) {
    if (!selectedProduct) {
      return;
    }

    if (editingLineId !== null) {
      // Update existing line
      setCart((prev) =>
        prev.map((line) =>
          line.id === editingLineId
            ? { ...line, quantity }
            : line,
        ),
      );
    } else {
      // Add new line or update existing product
      setCart((prev) => {
        const existingIndex = prev.findIndex(
          (line) => line.product.id === selectedProduct.id,
        );

        if (existingIndex >= 0) {
          // Update existing
          const updated = [...prev];
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: updated[existingIndex].quantity + quantity,
          };
          return updated;
        }

        // Add new
        return [
          ...prev,
          {
            id: `${selectedProduct.id}-${Date.now()}`,
            product: selectedProduct,
            quantity,
          },
        ];
      });
    }

    handleCloseDialog();
  }

  async function handleGenerateToken() {
    if (cart.length === 0 || isSaving) {
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    const items = cart.map((line) => ({
      product_name: line.product.name,
      price_type: line.product.price_type,
      unit_price: line.product.price,
      quantity: line.quantity,
    }));

    const result = await createOrder(items);

    setIsSaving(false);

    if (result.ok) {
      const lines = cart.map((line) => ({
        name: line.product.name,
        priceType: line.product.price_type,
        unitPrice: line.product.price,
        quantity: line.quantity,
        lineTotal: line.product.price * line.quantity,
      }));

      setCompletedOrder({
        tokenNumber: result.order.token_number,
        createdAt: result.order.created_at,
        totalAmount: result.order.total_amount,
        lines,
      });

      setView("success");
      setCart([]);
    } else {
      setSaveError(result.message);
    }
  }

  function handleNewOrder() {
    setView("grid");
    setCompletedOrder(null);
    setCart([]);
    setSaveError(null);
  }

  function handlePrint() {
    window.print();
  }

  useEffect(() => {
    if (view === "success" && completedOrder) {
      // Auto-print after a short delay to ensure the UI is rendered
      const timer = setTimeout(() => {
        window.print();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [view, completedOrder]);

  if (loadError) {
    return (
      <article className="mx-auto w-full max-w-4xl">
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-8 text-center sm:px-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-red-100 text-red-700">
            <AlertCircle className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-stone-900">
            Products could not load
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

  if (view === "success" && completedOrder) {
    return (
      <>
        <article className="mx-auto w-full max-w-md">
          <div className="rounded-3xl border-2 border-orange-200 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(124,45,18,0.38)] sm:p-8">
            <header className="text-center">
              <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 ring-1 ring-orange-200">
                <Receipt className="size-8" aria-hidden="true" />
              </span>
              <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-stone-900">
                {tokenPrefix}{completedOrder.tokenNumber}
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
                      {line.name}
                    </p>
                    <p className="text-sm font-semibold text-stone-500">
                      {formatQuantity(line.quantity, line.priceType)}
                    </p>
                  </div>
                  <p className="text-base font-bold text-orange-700">
                    {formatMoney(line.lineTotal)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-between rounded-xl bg-orange-50 px-4 py-3">
              <span className="text-sm font-bold text-stone-800">Total</span>
              <span className="text-lg font-extrabold text-orange-700">
                {formatMoney(completedOrder.totalAmount)}
              </span>
            </div>

            <div className="mt-6 flex gap-3">
              <Button
                type="button"
                onClick={handlePrint}
                className="h-12 flex-1 gap-2 rounded-xl border-2 border-orange-200 bg-white px-5 text-base font-bold text-orange-700 hover:bg-orange-50"
              >
                <Printer className="size-5" aria-hidden="true" />
                Print Again
              </Button>
              <Button
                type="button"
                onClick={handleNewOrder}
                className="h-12 flex-1 gap-2 rounded-xl bg-orange-700 px-5 text-base font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800"
              >
                <Plus className="size-5" aria-hidden="true" />
                New Order
              </Button>
            </div>
          </div>
        </article>

        {/* Thermal Printer Receipt - Hidden on screen, visible in print */}
        <div ref={printRef} className="thermal-receipt">
          {/* Customer Copy */}
          <div className="receipt-page">
            <div className="text-center">
              <h2 className="text-lg font-bold">{shopName}</h2>
              <div className="my-2 text-4xl font-bold">
                {tokenPrefix}{completedOrder.tokenNumber}
              </div>
              <div className="text-xs">
                {formatOrderDateTime(completedOrder.createdAt)}
              </div>
            </div>

            <div className="my-3 border-b border-dashed border-black"></div>

            <div className="space-y-1 text-xs">
              {completedOrder.lines.map((line, index) => (
                <div key={index} className="flex justify-between">
                  <div className="flex-1">
                    <div>{line.name}</div>
                    <div className="text-[10px]">
                      {formatQuantity(line.quantity, line.priceType)}
                    </div>
                  </div>
                  <div className="font-bold">
                    {formatMoney(line.lineTotal)}
                  </div>
                </div>
              ))}
            </div>

            <div className="my-3 border-b border-dashed border-black"></div>

            <div className="flex justify-between text-sm font-bold">
              <span>TOTAL</span>
              <span>{formatMoney(completedOrder.totalAmount)}</span>
            </div>

            <div className="my-3 border-b border-dashed border-black"></div>

            <div className="my-2 text-center text-xl font-bold">
              *** PAID ***
            </div>

            <div className="my-3 border-b border-dashed border-black"></div>

            <div className="text-center text-xs">
              Thank you for your visit!
            </div>

            <div className="mt-4 text-center text-[10px]">
              Customer Copy
            </div>
          </div>

          {/* Page Break */}
          <div className="page-break"></div>

          {/* Packing Copy */}
          <div className="receipt-page">
            <div className="text-center">
              <h2 className="text-sm font-bold">PACKING COPY</h2>
              <div className="my-2 text-5xl font-bold">
                {tokenPrefix}{completedOrder.tokenNumber}
              </div>
              <div className="text-xs">
                {formatOrderDateTime(completedOrder.createdAt)}
              </div>
            </div>

            <div className="my-3 border-b border-dashed border-black"></div>

            <div className="space-y-1 text-xs">
              {completedOrder.lines.map((line, index) => (
                <div key={index} className="flex justify-between">
                  <div className="flex-1">
                    <div>{line.name}</div>
                    <div className="text-[10px]">
                      {formatQuantity(line.quantity, line.priceType)}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="my-3 border-b border-dashed border-black"></div>

            <div className="my-3 border-b border-dashed border-black"></div>

            <div className="mt-4 text-center text-[10px]">
              Packing Copy
            </div>
          </div>
        </div>

        <style>{`
          @media print {
            @page {
              size: 80mm auto;
              margin: 0;
            }

            body * {
              visibility: hidden;
            }

            .thermal-receipt,
            .thermal-receipt * {
              visibility: visible;
            }

            .thermal-receipt {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
              font-family: 'Courier New', Courier, monospace;
              font-size: 12px;
              color: black;
              background: white;
            }

            .receipt-page {
              padding: 10px;
              min-height: 100vh;
              page-break-after: always;
            }

            .page-break {
              page-break-after: always;
            }

            .thermal-receipt .border-b {
              border-bottom-style: dashed !important;
            }

            .thermal-receipt .border-dashed {
              border-style: dashed !important;
            }
          }

          .thermal-receipt {
            display: none;
          }
        `}</style>
      </>
    );
  }

  return (
    <article className="mx-auto w-full max-w-4xl pb-24">
      <header className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
          <span className="size-1.5 rounded-full bg-orange-500" />
          Counter
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.75rem]">
          Generate Token
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-stone-600 sm:text-lg">
          Tap products to add them to the order, then generate a token when the
          customer is ready.
        </p>
      </header>

      {activeProducts.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-orange-200 bg-white/70 px-6 py-14 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 ring-1 ring-orange-200">
            <PackageOpen className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-5 text-xl font-extrabold tracking-tight text-stone-900">
            No active products
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-stone-500">
            Go to Products and activate at least one item to start generating
            tokens.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {activeProducts.map((product) => (
            <ProductPickerCard
              key={product.id}
              product={product}
              onSelect={handleSelectProduct}
            />
          ))}
        </div>
      )}

      {cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-orange-100 bg-white/95 backdrop-blur-sm sm:inset-x-auto sm:right-6 sm:left-auto sm:w-96 sm:rounded-t-2xl sm:border-l sm:border-r">
          <div className="flex h-full max-h-[50vh] flex-col">
            <div className="flex items-center justify-between border-b border-orange-100 px-4 py-3">
              <h2 className="text-sm font-bold text-stone-900">
                Order ({cart.length})
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCart([])}
                className="h-8 gap-1 text-xs font-bold text-stone-500 hover:text-stone-900"
              >
                <X className="size-3.5" aria-hidden="true" />
                Clear
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-2">
              <div className="space-y-2">
                {cart.map((line) => (
                  <div
                    key={line.id}
                    className="flex items-center justify-between rounded-xl border border-orange-100 bg-orange-50/40 px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-stone-900">
                        {line.product.name}
                      </p>
                      <p className="text-xs font-semibold text-stone-500">
                        {formatQuantity(line.quantity, line.product.price_type)} ·{" "}
                        {formatMoney(line.product.price * line.quantity)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEditLine(line.id)}
                        className="h-8 w-8 gap-0 p-0 text-stone-500 hover:bg-orange-100 hover:text-orange-700"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveLine(line.id)}
                        className="h-8 w-8 gap-0 p-0 text-stone-500 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-orange-100 px-4 py-3">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold text-stone-800">Total</span>
                <span className="text-lg font-extrabold text-orange-700">
                  {formatMoney(totalAmount)}
                </span>
              </div>

              {saveError && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-6 text-red-800"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{saveError}</span>
                </div>
              )}

              <Button
                type="button"
                onClick={handleGenerateToken}
                disabled={isSaving}
                className="h-12 w-full gap-2 rounded-xl bg-orange-700 px-5 text-base font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <Loader2
                      className="size-5 animate-spin"
                      aria-hidden="true"
                    />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-5" aria-hidden="true" />
                    Payment Received & Generate Token
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {selectedProduct && (
        <QuantityDialog
          product={selectedProduct}
          existingQuantity={
            editingLineId !== null
              ? cart.find((l) => l.id === editingLineId)?.quantity ?? null
              : null
          }
          onClose={handleCloseDialog}
          onConfirm={handleConfirmQuantity}
        />
      )}
    </article>
  );
}
