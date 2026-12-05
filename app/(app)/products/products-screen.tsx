"use client";

import { LocalLoading } from "@/components/local-loading";
import { ProductsClient } from "@/app/(app)/products/products-client";
import { useLocalProducts } from "@/lib/db/hooks";

export function ProductsScreen() {
  const products = useLocalProducts();

  if (!products) {
    return <LocalLoading />;
  }

  return <ProductsClient products={products} loadError={null} />;
}
