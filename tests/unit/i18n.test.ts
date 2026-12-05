import { describe, expect, it } from "vitest";

import { dictionaries } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";
import { ur } from "@/lib/i18n/ur";

describe("translation dictionaries", () => {
  it("en and ur have exactly the same keys", () => {
    const enKeys = Object.keys(en).sort();
    const urKeys = Object.keys(ur).sort();
    expect(urKeys).toEqual(enKeys);
  });

  it("no dictionary value is empty or whitespace", () => {
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim().length, `en:${key}`).toBeGreaterThan(0);
    }
    for (const [key, value] of Object.entries(ur)) {
      expect(value.trim().length, `ur:${key}`).toBeGreaterThan(0);
    }
  });

  it("dictionaries expose both languages", () => {
    expect(dictionaries.en).toBe(en);
    expect(dictionaries.ur).toBe(ur);
  });
});
