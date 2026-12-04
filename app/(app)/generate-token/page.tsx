import type { Metadata } from "next";

import { GenerateTokenClient } from "@/app/(app)/generate-token/generate-token-client";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings/actions";

export const metadata: Metadata = {
  title: "Generate Token",
};

export const instant = false;

export default async function GenerateTokenPage() {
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

  const settings = await getSettings();
  const tokenPrefix = settings?.token_prefix ?? "T-";

  return (
    <GenerateTokenClient
      products={products ?? []}
      tokenPrefix={tokenPrefix}
      shopName={settings?.shop_name ?? "Jalebi Point"}
      loadError={loadError}
    />
  );
}
