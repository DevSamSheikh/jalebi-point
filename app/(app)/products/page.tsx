import type { Metadata } from "next";

import { ProductsClient } from "@/app/(app)/products/products-client";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Products",
};

// The product list is read from Supabase with the signed-in session on every
// request, so this authenticated route intentionally blocks instead of
// prerendering a shell without data.
export const instant = false;

export default async function ProductsPage() {
  const supabase = await createClient();
  const { data: products, error } = await supabase
    .from("products")
    .select("*")
    .order("is_active", { ascending: false })
    .order("created_at", { ascending: true });

  const loadError = error
    ? error.code === "42P01" || error.code === "PGRST205"
      ? "The products table does not exist yet. Run the Supabase migration, then refresh this page."
      : "Could not load products from Supabase. Check your connection and try again."
    : null;

  return (
    <ProductsClient products={products ?? []} loadError={loadError} />
  );
}
