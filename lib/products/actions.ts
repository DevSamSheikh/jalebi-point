"use server";

import { revalidatePath } from "next/cache";

import type {
  ProductActionResult,
  ProductFormState,
} from "@/lib/products/types";
import type { PriceType } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const MAX_PRICE = 9_999_999_999.99;
const MAX_NAME_LENGTH = 100;

function isPriceType(value: string): value is PriceType {
  return value === "kg" || value === "plate";
}

function describeSupabaseError(code?: string) {
  if (code === "42P01" || code === "PGRST205") {
    return "The products table is not set up yet. Run the Supabase migration, then try again.";
  }

  if (code === "23505") {
    return "A product with this name already exists.";
  }

  if (code === "42501") {
    return "Your session cannot change products. Sign in again.";
  }

  return "Something went wrong with Supabase. Please try again.";
}

async function getAuthenticatedClient() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    return { supabase, user: null };
  }

  return { supabase, user: data.user };
}

export async function saveProduct(
  _previousState: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const rawId = String(formData.get("id") ?? "").trim();
  let id: number | null = null;

  if (rawId) {
    const parsedId = Number(rawId);

    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return { status: "error", message: "That product is not valid." };
    }

    id = parsedId;
  }

  const name = String(formData.get("name") ?? "").trim();
  const nameUr = String(formData.get("name_ur") ?? "").trim() || null;

  if (!name) {
    return { status: "error", message: "Enter a product name." };
  }

  if (name.length > MAX_NAME_LENGTH) {
    return {
      status: "error",
      message: `Product names must be ${MAX_NAME_LENGTH} characters or fewer.`,
    };
  }

  if (nameUr && nameUr.length > MAX_NAME_LENGTH) {
    return {
      status: "error",
      message: `Urdu names must be ${MAX_NAME_LENGTH} characters or fewer.`,
    };
  }

  const rawPrice = String(formData.get("price") ?? "").trim();
  const price = Number(rawPrice);

  if (!rawPrice || !Number.isFinite(price) || price <= 0) {
    return { status: "error", message: "Enter a price greater than 0." };
  }

  if (price > MAX_PRICE) {
    return { status: "error", message: "That price is too large." };
  }

  const normalizedPrice = Math.round(price);

  if (normalizedPrice < 1) {
    return { status: "error", message: "Price must be 1 or more." };
  }
  const rawPriceType = String(formData.get("price_type") ?? "");

  if (!isPriceType(rawPriceType)) {
    return { status: "error", message: "Choose Per Kg or Per Plate." };
  }

  const { supabase, user } = await getAuthenticatedClient();

  if (!user) {
    return {
      status: "error",
      message: "You need to sign in again before saving products.",
    };
  }

  if (id === null) {
    const { error } = await supabase.from("products").insert({
      name,
      name_ur: nameUr,
      price: normalizedPrice,
      price_type: rawPriceType,
    });

    if (error) {
      return { status: "error", message: describeSupabaseError(error.code) };
    }
  } else {
    const { data, error } = await supabase
      .from("products")
      .update({
        name,
        name_ur: nameUr,
        price: normalizedPrice,
        price_type: rawPriceType,
      })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      return { status: "error", message: describeSupabaseError(error.code) };
    }

    if (!data) {
      return { status: "error", message: "That product no longer exists." };
    }
  }

  revalidatePath("/products");

  return {
    status: "success",
    message: id === null ? "Product added." : "Product updated.",
  };
}

export async function setProductActive(
  id: number,
  isActive: boolean,
): Promise<ProductActionResult> {
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, message: "That product is not valid." };
  }

  if (isActive !== true && isActive !== false) {
    return { ok: false, message: "That status is not valid." };
  }

  const { supabase, user } = await getAuthenticatedClient();

  if (!user) {
    return {
      ok: false,
      message: "You need to sign in again before changing products.",
    };
  }

  const { data, error } = await supabase
    .from("products")
    .update({ is_active: isActive })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, message: describeSupabaseError(error.code) };
  }

  if (!data) {
    return { ok: false, message: "That product no longer exists." };
  }

  revalidatePath("/products");

  return {
    ok: true,
    message: isActive ? "Product activated." : "Product deactivated.",
  };
}

export async function deleteProduct(id: number): Promise<ProductActionResult> {
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, message: "That product is not valid." };
  }

  const { supabase, user } = await getAuthenticatedClient();

  if (!user) {
    return {
      ok: false,
      message: "You need to sign in again before deleting products.",
    };
  }

  const { data, error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, message: describeSupabaseError(error.code) };
  }

  if (!data) {
    return { ok: false, message: "That product no longer exists." };
  }

  revalidatePath("/products");

  return { ok: true, message: "Product deleted." };
}
