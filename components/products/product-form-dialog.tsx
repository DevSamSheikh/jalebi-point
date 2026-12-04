"use client";

import { useActionState, useEffect } from "react";
import {
  AlertCircle,
  Loader2,
  Scale,
  Save,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";

import { useShopSettings } from "@/components/shop-settings-provider";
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
import { saveProduct } from "@/lib/products/actions";
import type { ProductFormState } from "@/lib/products/types";
import type { Product } from "@/lib/supabase/database.types";

const initialState: ProductFormState = {
  status: "idle",
  message: "",
};

type ProductFormDialogProps = {
  product: Product | null;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export function ProductFormDialog({
  product,
  onClose,
  onSaved,
}: ProductFormDialogProps) {
  const [state, formAction, isPending] = useActionState(
    saveProduct,
    initialState,
  );
  const { currencySymbol } = useShopSettings();
  const isEditing = Boolean(product);

  useEffect(() => {
    if (state.status === "success") {
      onSaved(state.message);
    }
  }, [onSaved, state]);

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) {
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-orange-100 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-orange-700 uppercase">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {isEditing ? "Edit product" : "New product"}
          </span>
          <DialogTitle>
            {isEditing ? `Edit ${product?.name}` : "Add a product"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update the name, price, or how this product is sold."
              : "Add a sweet to the menu with its price in Pakistani Rupees."}
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-5">
          {product ? (
            <input type="hidden" name="id" value={product.id} />
          ) : null}

          <div className="space-y-2">
            <label
              htmlFor="product-name"
              className="block text-sm font-bold text-stone-800"
            >
              Product name
            </label>
            <Input
              id="product-name"
              name="name"
              type="text"
              defaultValue={product?.name ?? ""}
              placeholder="e.g. Jalebi"
              required
              maxLength={100}
              autoComplete="off"
              disabled={isPending}
              className="h-12 rounded-xl border-orange-200 bg-orange-50/40 px-3.5 text-base shadow-sm placeholder:text-stone-400 focus-visible:border-orange-500 focus-visible:ring-orange-500/25"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="product-price"
              className="block text-sm font-bold text-stone-800"
            >
              Price
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-extrabold text-stone-500">
                {currencySymbol}
              </span>
              <Input
                id="product-price"
                name="price"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                defaultValue={product ? String(product.price) : ""}
                placeholder="1200"
                required
                disabled={isPending}
                className="h-12 rounded-xl border-orange-200 bg-orange-50/40 pr-3.5 pl-10 text-base shadow-sm placeholder:text-stone-400 focus-visible:border-orange-500 focus-visible:ring-orange-500/25"
              />
            </div>
            <p className="text-xs leading-5 text-stone-500">
              Enter the price for one kilogram or one plate.
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-bold text-stone-800">
              Price type
            </legend>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50/40 px-3 text-sm font-bold text-stone-700 transition-colors hover:bg-orange-50 focus-within:ring-2 focus-within:ring-orange-500/30 has-[:checked]:border-orange-500 has-[:checked]:bg-orange-100 has-[:checked]:text-orange-800">
                <input
                  type="radio"
                  name="price_type"
                  value="kg"
                  defaultChecked={(product?.price_type ?? "kg") === "kg"}
                  required
                  disabled={isPending}
                  className="sr-only"
                />
                <Scale className="size-5" aria-hidden="true" />
                Per Kg
              </label>

              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50/40 px-3 text-sm font-bold text-stone-700 transition-colors hover:bg-orange-50 focus-within:ring-2 focus-within:ring-orange-500/30 has-[:checked]:border-orange-500 has-[:checked]:bg-orange-100 has-[:checked]:text-orange-800">
                <input
                  type="radio"
                  name="price_type"
                  value="plate"
                  defaultChecked={product?.price_type === "plate"}
                  required
                  disabled={isPending}
                  className="sr-only"
                />
                <UtensilsCrossed className="size-5" aria-hidden="true" />
                Per Plate
              </label>
            </div>
          </fieldset>

          {state.status === "error" && state.message ? (
            <div
              role="alert"
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm leading-6 text-red-800"
            >
              <AlertCircle
                className="mt-0.5 size-5 shrink-0"
                aria-hidden="true"
              />
              <span>{state.message}</span>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
              className="h-11 w-full rounded-xl border-orange-200 bg-white text-sm font-bold text-stone-700 hover:bg-orange-50 sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="h-11 w-full rounded-xl bg-orange-700 text-sm font-bold shadow-lg shadow-orange-700/20 hover:bg-orange-800 sm:w-auto"
            >
              {isPending ? (
                <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-5" aria-hidden="true" />
              )}
              {isPending
                ? "Saving..."
                : isEditing
                  ? "Save changes"
                  : "Add product"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
