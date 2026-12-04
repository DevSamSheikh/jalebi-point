"use client";

import { Plus } from "lucide-react";

import { formatProductPrice } from "@/lib/products/format";
import type { Product } from "@/lib/supabase/database.types";

type ProductPickerCardProps = {
  product: Product;
  onSelect: (product: Product) => void;
};

export function ProductPickerCard({
  product,
  onSelect,
}: ProductPickerCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group flex min-h-24 w-full flex-col justify-between gap-3 rounded-2xl border border-orange-100 bg-white p-4 text-left shadow-[0_16px_40px_-32px_rgba(124,45,18,0.5)] transition-colors hover:border-orange-300 hover:bg-orange-50/60 focus-visible:ring-2 focus-visible:ring-orange-500/50 focus-visible:outline-none active:translate-y-px"
      aria-label={`Add ${product.name}, ${formatProductPrice(product.price, product.price_type)}`}
    >
      <span className="flex w-full items-start justify-between gap-2">
        <span className="min-w-0 text-lg leading-tight font-extrabold tracking-tight text-stone-900">
          {product.name}
        </span>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700 transition-colors group-hover:bg-orange-600 group-hover:text-white">
          <Plus className="size-4" aria-hidden="true" />
        </span>
      </span>
      <span className="text-sm font-bold text-orange-700">
        {formatProductPrice(product.price, product.price_type)}
      </span>
    </button>
  );
}
