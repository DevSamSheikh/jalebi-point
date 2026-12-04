"use server";

import { revalidatePath } from "next/cache";

import { round3, roundMoney } from "@/lib/orders/format";
import type {
  CreateOrderResult,
  OrderActionResult,
} from "@/lib/orders/types";
import type {
  CreateOrderItem,
  PriceType,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const MAX_AMOUNT = 9_999_999_999.99;
const MAX_QUANTITY = 9_999_999.999;
const MAX_NAME_LENGTH = 100;

function isPriceType(value: string): value is PriceType {
  return value === "kg" || value === "plate";
}

function describeOrderError(code?: string, message?: string) {
  if (code === "42P01" || code === "PGRST205") {
    return "The shop tables are not set up yet. Run the Supabase migration, then try again.";
  }

  if (code === "42883") {
    return "The create_order database function is missing. Run the Supabase migration again.";
  }

  if (code === "42501") {
    return "Your session cannot create orders. Sign in again.";
  }

  if (code === "22023") {
    return message ?? "The order items are not valid.";
  }

  return (
    message ||
    "Something went wrong while saving the order. Please try again."
  );
}

export async function createOrder(
  items: CreateOrderItem[],
): Promise<CreateOrderResult> {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      ok: false,
      message: "Add at least one item before generating a token.",
    };
  }

  const normalized: CreateOrderItem[] = [];

  for (const item of items) {
    const name = String(item.product_name ?? "").trim();

    if (!name || name.length > MAX_NAME_LENGTH) {
      return {
        ok: false,
        message: "One of the order items has an invalid name.",
      };
    }

    if (!isPriceType(item.price_type)) {
      return {
        ok: false,
        message: "One of the order items has an invalid price type.",
      };
    }

    const unitPrice = Number(item.unit_price);

    if (
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      unitPrice > MAX_AMOUNT
    ) {
      return {
        ok: false,
        message: "One of the order items has an invalid price.",
      };
    }

    const quantity = Number(item.quantity);

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > MAX_QUANTITY
    ) {
      return {
        ok: false,
        message: "One of the order items has an invalid quantity.",
      };
    }

    if (item.price_type === "plate" && !Number.isInteger(quantity)) {
      return {
        ok: false,
        message: "Plate quantities must be whole numbers.",
      };
    }

    normalized.push({
      product_name: name,
      price_type: item.price_type,
      unit_price: roundMoney(unitPrice),
      quantity: item.price_type === "plate" ? quantity : round3(quantity),
    });
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return {
      ok: false,
      message: "You need to sign in again before creating an order.",
    };
  }

  const { data: order, error } = await supabase.rpc("create_order", {
    p_items: normalized,
  });

  if (error || !order) {
    return {
      ok: false,
      message: describeOrderError(error?.code, error?.message),
    };
  }

  const { data: orderItems, error: itemsError } = await supabase
    .from("order_items")
    .select("*")
    .eq("order_id", order.id)
    .order("id", { ascending: true });

  revalidatePath("/orders");
  revalidatePath("/revenue");

  return {
    ok: true,
    order,
    items: itemsError ? [] : (orderItems ?? []),
  };
}

/** Move a pending order to served or cancelled. Handled orders are never changed again. */
export async function setOrderStatus(
  id: number,
  status: "served" | "cancelled",
): Promise<OrderActionResult> {
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, message: "That order is not valid." };
  }

  if (status !== "served" && status !== "cancelled") {
    return { ok: false, message: "That order status is not valid." };
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return {
      ok: false,
      message: "You need to sign in again before updating orders.",
    };
  }

  const { data, error } = await supabase
    .from("orders")
    .update({
      status,
      served_at: status === "served" ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, message: describeOrderError(error.code, error.message) };
  }

  if (!data) {
    return {
      ok: false,
      message: "This order was already handled. Check the latest status.",
    };
  }

  revalidatePath("/orders");
  revalidatePath("/revenue");

  return {
    ok: true,
    message:
      status === "served" ? "Order marked as served." : "Order cancelled.",
  };
}
