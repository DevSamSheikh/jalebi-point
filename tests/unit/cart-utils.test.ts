import { describe, expect, it } from "vitest";

import {
  formatMoney,
  gramsToRupees,
  lineTotal,
  packPrice,
  round3,
  rupeesToGrams,
  type TokenLine,
} from "@/components/token/cart-utils";
import { formatWeight, roundMoney } from "@/lib/orders/format";
import type { Product } from "@/lib/supabase/database.types";

const kgProduct = {
  id: 1,
  name: "Jalebi",
  price: 800,
  price_type: "kg",
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
} as Product;

const plateProduct = {
  id: 2,
  name: "Gulab Jamun Plate",
  price: 150,
  price_type: "plate",
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
} as Product;

function kgLine(overrides: Partial<TokenLine>): TokenLine {
  return {
    id: "l1",
    product: kgProduct,
    mode: "weight",
    weightGrams: 500,
    amount: 0,
    quantity: 1,
    ...overrides,
  };
}

describe("rupeesToGrams", () => {
  it("converts Rs 100 at Rs 800/kg to 125 g", () => {
    expect(rupeesToGrams(100, 800)).toBe(125);
  });

  it("converts Rs 100 at Rs 700/kg to ~142.857 g", () => {
    expect(rupeesToGrams(100, 700)).toBe(142.857);
  });

  it("converts Rs 1000 at Rs 1200/kg to ~833.333 g", () => {
    expect(rupeesToGrams(1000, 1200)).toBe(833.333);
  });

  it("returns 0 for a zero price", () => {
    expect(rupeesToGrams(100, 0)).toBe(0);
  });
});

describe("gramsToRupees / packPrice", () => {
  it("Rs 100 at Rs 800/kg round-trips to 125 g and back to Rs 100", () => {
    const grams = rupeesToGrams(100, 800);
    expect(gramsToRupees(grams, 800)).toBe(100);
  });

  it("charges whole rupees for a weight selection", () => {
    const line = kgLine({ weightGrams: 333 });
    // 0.333 kg * 800 = 266.4 -> 266
    expect(packPrice(line)).toBe(266);
    expect(lineTotal(line)).toBe(266);
  });

  it("amount mode charges the entered rupee amount, not the derived weight", () => {
    const line = kgLine({ mode: "amount", amount: 100, weightGrams: 125 });
    expect(packPrice(line)).toBe(100);
    expect(lineTotal(line)).toBe(100);
  });
});

describe("lineTotal", () => {
  it("multiplies pack price by quantity for plates", () => {
    const line: TokenLine = {
      id: "p1",
      product: plateProduct,
      mode: "plate",
      weightGrams: 0,
      amount: 0,
      quantity: 3,
    };
    expect(packPrice(line)).toBe(150);
    expect(lineTotal(line)).toBe(450);
  });

  it("multiplies weight pack price by pack count", () => {
    const line = kgLine({ weightGrams: 250, quantity: 2 });
    // 0.25 kg * 800 = 200 per pack, x2 = 400
    expect(lineTotal(line)).toBe(400);
  });

  it("multiplies amount pack price by pack count", () => {
    const line = kgLine({ mode: "amount", amount: 100, weightGrams: 125, quantity: 2 });
    expect(lineTotal(line)).toBe(200);
  });
});

describe("rounding helpers", () => {
  it("roundMoney rounds to whole rupees", () => {
    expect(roundMoney(266.4)).toBe(266);
    expect(roundMoney(266.5)).toBe(267);
    expect(roundMoney(100.49)).toBe(100);
  });

  it("round3 keeps three decimals", () => {
    expect(round3(0.14285714)).toBe(0.143);
  });

  it("formatMoney uses the Rs prefix", () => {
    expect(formatMoney(250)).toBe("Rs 250");
    expect(formatMoney(1234)).toBe("Rs 1,234");
  });

  it("formatWeight shows grams under 1 kg", () => {
    expect(formatWeight(0.083)).toBe("83 g");
    expect(formatWeight(0.25)).toBe("250 g");
  });

  it("formatWeight shows kg at 1 kg and above", () => {
    expect(formatWeight(1)).toBe("1 Kg");
    expect(formatWeight(1.5)).toBe("1.5 Kg");
  });
});
