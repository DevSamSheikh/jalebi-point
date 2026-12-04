"use client";

import { useState } from "react";
import { Scale, UtensilsCrossed } from "lucide-react";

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
  formatMoney,
  formatQuantity,
  formatWeight,
  round2,
  round3,
} from "@/lib/orders/format";
import { formatProductPrice } from "@/lib/products/format";
import type { Product } from "@/lib/supabase/database.types";

const AMOUNT_PRESETS = [100, 200, 500, 1000];
const WEIGHT_PRESETS = [
  { value: 0.25, label: "1/4 Kg" },
  { value: 0.5, label: "1/2 Kg" },
  { value: 1, label: "1 Kg" },
  { value: 2, label: "2 Kg" },
];
const PLATE_PRESETS = [1, 2, 3, 4, 5];

type QuantityMode = "amount" | "weight";

type QuantityDialogProps = {
  product: Product;
  existingQuantity: number | null;
  onClose: () => void;
  onConfirm: (quantity: number) => void;
};

const quickButtonClass =
  "flex min-h-12 items-center justify-center rounded-xl border border-orange-200 bg-white px-1 text-sm font-bold text-stone-800 transition-colors hover:border-orange-400 hover:bg-orange-50 focus-visible:ring-2 focus-visible:ring-orange-500/40 focus-visible:outline-none active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40";

export function QuantityDialog({
  product,
  existingQuantity,
  onClose,
  onConfirm,
}: QuantityDialogProps) {
  const isKg = product.price_type === "kg";
  const isEditing = existingQuantity !== null;
  const [mode, setMode] = useState<QuantityMode>(
    isKg && isEditing ? "weight" : "amount",
  );
  const [customValue, setCustomValue] = useState(
    isEditing ? String(existingQuantity) : "",
  );

  function changeMode(nextMode: QuantityMode) {
    if (nextMode === mode) {
      return;
    }

    const parsed = Number(customValue);

    if (
      customValue.trim() &&
      Number.isFinite(parsed) &&
      parsed > 0 &&
      product.price > 0
    ) {
      if (nextMode === "amount") {
        setCustomValue(String(round2(parsed * product.price)));
      } else {
        setCustomValue(String(round3(parsed / product.price)));
      }
    } else {
      setCustomValue("");
    }

    setMode(nextMode);
  }

  const parsedValue = Number(customValue);
  const hasValue =
    customValue.trim() !== "" &&
    Number.isFinite(parsedValue) &&
    parsedValue > 0;

  let customQuantity: number | null = null;
  let preview: string | null = null;
  let customError: string | null = null;

  if (hasValue) {
    if (isKg && mode === "amount") {
      if (product.price <= 0) {
        customError = "Set a price for this product in Products first.";
      } else {
        customQuantity = round3(parsedValue / product.price);
        preview = `${formatMoney(parsedValue)} = ${formatWeight(customQuantity)}`;
      }
    } else if (isKg) {
      customQuantity = round3(parsedValue);
      preview = `${formatWeight(customQuantity)} = ${formatMoney(
        round2(product.price * customQuantity),
      )}`;
    } else if (!Number.isInteger(parsedValue)) {
      customError = "Plates must be a whole number.";
    } else {
      customQuantity = parsedValue;
      preview = `${formatQuantity(customQuantity, "plate")} = ${formatMoney(
        round2(product.price * customQuantity),
      )}`;
    }
  } else if (customValue.trim() !== "") {
    customError = "Enter a number greater than 0.";
  }

  if (customQuantity !== null && customQuantity <= 0) {
    customQuantity = null;
    preview = null;
    customError = "That amount is too small.";
  }

  function confirmCustom() {
    if (customQuantity !== null && customQuantity > 0) {
      onConfirm(customQuantity);
    }
  }

  function confirmAmountPreset(amount: number) {
    if (product.price <= 0) {
      return;
    }

    const quantity = round3(amount / product.price);

    if (quantity > 0) {
      onConfirm(quantity);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            {isKg ? (
              <Scale className="size-3.5" aria-hidden="true" />
            ) : (
              <UtensilsCrossed className="size-3.5" aria-hidden="true" />
            )}
            {isKg ? "Per Kg" : "Per Plate"}
          </span>
          <DialogTitle>
            {isEditing ? `Edit ${product.name}` : product.name}
          </DialogTitle>
          <DialogDescription>
            {formatProductPrice(product.price, product.price_type)}. Tap a quick
            option or enter your own.
          </DialogDescription>
        </DialogHeader>

        {isEditing ? (
          <p className="rounded-xl bg-orange-50 px-3.5 py-2.5 text-sm font-medium text-orange-800 ring-1 ring-orange-100">
            Currently {formatQuantity(existingQuantity, product.price_type)} ·{" "}
            {formatMoney(round2(product.price * existingQuantity))}
          </p>
        ) : null}

        {isKg ? (
          <div className="space-y-5">
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-stone-800">Quick amount</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {AMOUNT_PRESETS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => confirmAmountPreset(amount)}
                    disabled={product.price <= 0}
                    className={quickButtonClass}
                  >
                    {formatMoney(amount)}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold text-stone-800">Quick weight</h3>
              <div className="grid grid-cols-4 gap-2">
                {WEIGHT_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => onConfirm(preset.value)}
                    className={quickButtonClass}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2.5">
              <h3 className="text-sm font-bold text-stone-800">
                Or enter a custom amount
              </h3>

              <div className="grid grid-cols-2 gap-1 rounded-xl bg-orange-100/70 p-1">
                <button
                  type="button"
                  onClick={() => changeMode("amount")}
                  aria-pressed={mode === "amount"}
                  className={`min-h-10 rounded-lg text-sm font-bold transition-colors ${
                    mode === "amount"
                      ? "bg-white text-orange-800 shadow-sm"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Rupees
                </button>
                <button
                  type="button"
                  onClick={() => changeMode("weight")}
                  aria-pressed={mode === "weight"}
                  className={`min-h-10 rounded-lg text-sm font-bold transition-colors ${
                    mode === "weight"
                      ? "bg-white text-orange-800 shadow-sm"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  Kg
                </button>
              </div>

              <div className="relative">
                {mode === "amount" ? (
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-extrabold text-stone-500">
                    Rs
                  </span>
                ) : null}
                <Input
                  type="number"
                  inputMode="decimal"
                  min="0.001"
                  step={mode === "amount" ? "0.01" : "0.001"}
                  value={customValue}
                  onChange={(event) => setCustomValue(event.target.value)}
                  placeholder={mode === "amount" ? "100" : "0.5"}
                  aria-label={
                    mode === "amount" ? "Amount in rupees" : "Weight in Kg"
                  }
                  className={`h-12 rounded-xl border-orange-200 bg-orange-50/40 text-base shadow-sm placeholder:text-stone-400 focus-visible:border-orange-500 focus-visible:ring-orange-500/25 ${
                    mode === "amount" ? "pr-3.5 pl-10" : "pr-10 pl-3.5"
                  }`}
                />
                {mode === "weight" ? (
                  <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm font-extrabold text-stone-500">
                    Kg
                  </span>
                ) : null}
              </div>

              <p
                aria-live="polite"
                className={`min-h-6 rounded-lg px-1 text-sm font-semibold ${
                  customError ? "text-red-700" : "text-orange-800"
                }`}
              >
                {customError ?? preview ?? " "}
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-stone-800">
                Quick quantity
              </h3>
              <div className="grid grid-cols-5 gap-2">
                {PLATE_PRESETS.map((plates) => (
                  <button
                    key={plates}
                    type="button"
                    onClick={() => onConfirm(plates)}
                    className={quickButtonClass}
                  >
                    {plates}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2.5">
              <label
                htmlFor="custom-plate-quantity"
                className="block text-sm font-bold text-stone-800"
              >
                Or enter a custom quantity
              </label>
              <div className="relative">
                <Input
                  id="custom-plate-quantity"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  value={customValue}
                  onChange={(event) => setCustomValue(event.target.value)}
                  placeholder="6"
                  className="h-12 rounded-xl border-orange-200 bg-orange-50/40 pr-16 pl-3.5 text-base shadow-sm placeholder:text-stone-400 focus-visible:border-orange-500 focus-visible:ring-orange-500/25"
                />
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm font-bold text-stone-500">
                  plates
                </span>
              </div>

              <p
                aria-live="polite"
                className={`min-h-6 rounded-lg px-1 text-sm font-semibold ${
                  customError ? "text-red-700" : "text-orange-800"
                }`}
              >
                {customError ?? preview ?? " "}
              </p>
            </section>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-11 w-full rounded-xl border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={confirmCustom}
            disabled={customQuantity === null}
            className="h-11 w-full rounded-xl bg-orange-700 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
          >
            {isEditing ? "Save changes" : "Add to order"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
