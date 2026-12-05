"use client";

import { useState } from "react";
import { Scale, Trash2, UtensilsCrossed } from "lucide-react";

import { useTranslation } from "@/components/language-provider";
import { useShopSettings } from "@/components/shop-settings-provider";
import { formatMoney, formatWeight, round3, roundMoney } from "@/lib/orders/format";
import { productDisplayName } from "@/lib/products/format";
import { rupeesToGrams } from "./cart-utils";
import type { OrderMode } from "./cart-utils";
import type { Product } from "@/lib/supabase/database.types";

const COUNTS = [1, 2, 3, 4, 5];
const AMOUNTS = [100, 200, 500, 1000];
const WEIGHTS = [0.25, 0.5, 1, 2];
type Mode = "rupees" | "kg";

const chip = (active: boolean) =>
  `h-12 rounded-lg border text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
    active
      ? "border-orange-500 bg-orange-50 text-orange-700"
      : "border-orange-200 bg-white text-stone-800 hover:bg-orange-50"
  }`;

type Props = {
  product: Product;
  initialQty: number | null; // null = new item, number = editing (plates or kg)
  initialMode?: OrderMode; // for editing
  initialWeightGrams?: number; // for editing weight/amount
  initialAmount?: number; // for editing amount
  onSubmit: (weightGrams: number, amount: number, mode: OrderMode, quantity: number) => void;
  onRemove: () => void;
  onClose: () => void;
};

export function QuantityPicker({
  product,
  initialQty,
  initialMode,
  initialWeightGrams,
  initialAmount,
  onSubmit,
  onRemove,
  onClose,
}: Props) {
  const { language, t } = useTranslation();
  const { currencySymbol } = useShopSettings();
  const isKg = product.price_type === "kg";
  const editing =
    initialQty != null ||
    (initialWeightGrams ?? 0) > 0 ||
    (initialAmount ?? 0) > 0;
  const presets = isKg ? WEIGHTS : COUNTS;
  const presetHit = editing && presets.includes(initialQty!);

  const [qty, setQty] = useState(initialQty ?? 0); // for plate mode
  const [weightGrams, setWeightGrams] = useState(initialWeightGrams ?? 0); // for weight/amount modes
  const [amount, setAmount] = useState(initialAmount ?? 0); // for amount mode (0 = weight mode)
  const [picked, setPicked] = useState<string | null>(presetHit ? `q:${initialQty}` : null);
  const [custom, setCustom] = useState(editing && !presetHit ? String(initialQty) : "");
  const [mode, setMode] = useState<Mode>(
    initialMode === "amount" ? "rupees" : "kg",
  );

  // pick a quick option: kind "weight" = kg presets, "amount" = rupee presets
  const pick = (key: string, kind: "weight" | "amount", value: number) => {
    setPicked(key);
    setCustom("");
    if (!isKg) {
      setQty(round3(value));
      return;
    }
    if (kind === "amount") {
      setMode("rupees");
      setAmount(value);
      setWeightGrams(rupeesToGrams(value, product.price));
    } else {
      setMode("kg");
      setAmount(0);
      setWeightGrams(round3(value * 1000));
    }
  };

  const typeCustom = (v: string) => {
    setPicked(null);
    setCustom(v);
    const n = parseFloat(v);
    if (!(n > 0)) {
      setWeightGrams(0);
      setAmount(0);
      setQty(0);
      return;
    }
    if (!isKg) {
      setQty(Math.floor(n));
      return;
    }
    if (mode === "rupees") {
      // Amount mode: store amount, calculate weight
      setAmount(n);
      setWeightGrams(rupeesToGrams(n, product.price));
    } else {
      // Weight mode: input is kg, store grams
      setAmount(0);
      setWeightGrams(round3(n * 1000));
    }
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    if (!custom) return;
    if (m === "kg") {
      // show the weight in kg
      setCustom(weightGrams > 0 ? String(round3(weightGrams / 1000)) : "");
    } else {
      // show the rupee amount (derive from weight if no amount stored)
      const rs = amount > 0 ? amount : roundMoney((weightGrams / 1000) * product.price);
      setCustom(rs > 0 ? String(rs) : "");
    }
  };

  const canSubmit = isKg ? weightGrams > 0 && (mode === "kg" || amount > 0) : qty > 0;
  const customInvalid = custom.trim().length > 0 && !(parseFloat(custom) > 0);

  const submit = () => {
    if (!canSubmit) return;
    if (isKg) {
      onSubmit(weightGrams, mode === "rupees" ? amount : 0, mode === "rupees" ? "amount" : "weight", 1);
    } else {
      onSubmit(0, 0, "plate", qty);
    }
  };
  const canPickAmount = isKg && product.price > 0;

  return (
    <>
      <div className="shrink-0 pt-5 pb-3 pe-14 ps-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
          {isKg ? <Scale className="size-3.5" /> : <UtensilsCrossed className="size-3.5" />}
          {isKg ? t("quantity.perKg") : t("quantity.perPlate")}
        </span>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
          {productDisplayName(product, language)}
        </h2>
        <p className="mt-1 text-sm text-stone-500">
          {t("quantity.hint", {
            price: `${formatMoney(product.price, currencySymbol)} ${
              isKg ? t("token.perKg") : t("token.perPlate")
            }`,
          })}
        </p>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-5">
        {isKg ? (
          <>
            <section>
              <h3 className="mb-2 text-sm font-semibold text-stone-700">
                {t("quantity.quickAmount")}
              </h3>
              <div className="grid grid-cols-4 gap-2">
                {AMOUNTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => canPickAmount && pick(`a:${a}`, "amount", a)}
                    disabled={!canPickAmount}
                    className={`${chip(picked === `a:${a}`)} disabled:cursor-not-allowed disabled:opacity-40`}
                  >
                    {formatMoney(a, currencySymbol)}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3 className="mb-2 text-sm font-semibold text-stone-700">
                {t("quantity.quickWeight")}
              </h3>
              <div className="grid grid-cols-4 gap-2">
                {WEIGHTS.map((w) => (
                  <button key={w} onClick={() => pick(`q:${w}`, "weight", w)} className={chip(picked === `q:${w}`)}>
                    {formatWeight(w)}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3 className="mb-2 text-sm font-semibold text-stone-700">
                {t("quantity.customAmount")}
              </h3>
              <div className="grid grid-cols-2 rounded-lg bg-orange-50 p-1">
                {(["rupees", "kg"] as Mode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => switchMode(m)}
                    className={`h-10 rounded-md text-sm font-semibold capitalize transition ${
                      mode === m ? "bg-white text-orange-700 shadow-sm" : "text-stone-600"
                    }`}
                  >
                    {m === "kg" ? t("quantity.kg") : t("quantity.rupees")}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex h-12 items-center gap-2 rounded-lg border border-orange-200 bg-orange-50/40 px-4 focus-within:ring-2 focus-within:ring-orange-500">
                {mode === "rupees" && (
                  <span className="text-sm font-semibold text-stone-500">
                    {currencySymbol}
                  </span>
                )}
                <input
                  value={custom}
                  onChange={(e) => typeCustom(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
                  inputMode="decimal"
                  placeholder={mode === "rupees" ? "100" : "0.75"}
                  aria-invalid={customInvalid}
                  className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-400"
                />
                {mode === "kg" && (
                  <span className="text-sm font-semibold text-stone-500">
                    {t("quantity.kg")}
                  </span>
                )}
              </div>
              {customInvalid ? (
                <p className="mt-1.5 text-xs font-semibold text-red-700">
                  {t("quantity.invalidNumber")}
                </p>
              ) : null}
            </section>
          </>
        ) : (
          <>
            <section>
              <h3 className="mb-2 text-sm font-semibold text-stone-700">
                {t("quantity.quickQuantity")}
              </h3>
              <div className="grid grid-cols-5 gap-2">
                {COUNTS.map((c) => (
                  <button key={c} onClick={() => pick(`q:${c}`, "weight", c)} className={chip(picked === `q:${c}`)}>
                    {c}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h3 className="mb-2 text-sm font-semibold text-stone-700">
                {t("quantity.customQuantity")}
              </h3>
              <div className="flex h-12 items-center gap-2 rounded-lg border border-orange-200 bg-orange-50/40 px-4 focus-within:ring-2 focus-within:ring-orange-500">
                <input
                  value={custom}
                  onChange={(e) => typeCustom(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
                  inputMode="numeric"
                  placeholder="6"
                  aria-invalid={customInvalid}
                  className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-400"
                />
                <span className="text-sm font-semibold text-stone-500">
                  {t("quantity.plates")}
                </span>
              </div>
              {customInvalid ? (
                <p className="mt-1.5 text-xs font-semibold text-red-700">
                  {t("quantity.invalidQuantity")}
                </p>
              ) : null}
            </section>
          </>
        )}
      </div>

      <div className="shrink-0 border-t border-orange-100 bg-orange-50/50 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:rounded-b-xl">
        <p className="mb-3 flex items-baseline justify-between text-sm text-stone-600">
          <span>
            {isKg
              ? weightGrams > 0
                ? `${formatWeight(weightGrams / 1000)}${amount ? ` (${formatMoney(amount, currencySymbol)})` : ""}`
                : t("quantity.pick")
              : qty > 0
                ? `${qty} ${t(qty === 1 ? "quantity.plateOne" : "quantity.plates")}`
                : t("quantity.pick")}
          </span>
          <span className="text-xl font-extrabold tracking-tight text-stone-900">
            {isKg
              ? weightGrams > 0
                ? formatMoney(
                    roundMoney((weightGrams / 1000) * product.price),
                    currencySymbol,
                  )
                : formatMoney(0, currencySymbol)
              : qty > 0
                ? formatMoney(
                    roundMoney(product.price * qty),
                    currencySymbol,
                  )
                : formatMoney(0, currencySymbol)}
          </span>
        </p>
        <div className="flex gap-2">
          {editing && (
            <button
              onClick={onRemove}
              aria-label={t("quantity.remove", {
                name: productDisplayName(product, language),
              })}
              className="grid size-12 shrink-0 place-items-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"
            >
              <Trash2 className="size-5" />
            </button>
          )}
          <button
            onClick={onClose}
            className="h-12 rounded-lg border border-orange-200 bg-white px-4 font-semibold text-stone-700 hover:bg-orange-50"
          >
            {t("common.cancel")}
          </button>
          <button
            onClick={submit}
            disabled={!canSubmit}
            className="h-12 flex-1 rounded-lg bg-orange-600 font-semibold text-white transition hover:bg-orange-700 disabled:bg-orange-200"
          >
            {editing ? t("quantity.updateOrder") : t("quantity.addToOrder")}
          </button>
        </div>
      </div>
    </>
  );
}
