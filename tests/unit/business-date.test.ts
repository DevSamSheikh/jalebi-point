import { describe, expect, it } from "vitest";

import {
  businessDateKey,
  businessDayRange,
  karachiDateKey,
  normalizeDayCutoff,
} from "@/lib/db/dates";

// Asia/Karachi is UTC+5 all year (no DST).
// 2026-12-06 01:30 PKT = 2026-12-05 20:30 UTC
// 2026-12-06 04:00 PKT = 2026-12-05 23:00 UTC
// 2026-12-06 23:59 PKT = 2026-12-06 18:59 UTC

describe("businessDateKey", () => {
  it("assigns 01:30 AM before the cutoff to the previous business day", () => {
    const moment = new Date("2026-12-05T20:30:00.000Z"); // 01:30 PKT Dec 6

    expect(businessDateKey(moment, "04:00")).toBe("2026-12-05");
    expect(karachiDateKey(moment)).toBe("2026-12-06");
  });

  it("assigns exactly the cutoff time to the new business day", () => {
    const moment = new Date("2026-12-05T23:00:00.000Z"); // 04:00 PKT Dec 6

    expect(businessDateKey(moment, "04:00")).toBe("2026-12-06");
  });

  it("assigns 11:59 PM to the same business day", () => {
    const moment = new Date("2026-12-06T18:59:00.000Z"); // 23:59 PKT Dec 6

    expect(businessDateKey(moment, "04:00")).toBe("2026-12-06");
  });

  it("a 00:00 cutoff behaves like the plain Karachi calendar date", () => {
    const afterMidnight = new Date("2026-12-05T19:00:01.000Z"); // 00:00:01 PKT Dec 6
    const beforeMidnight = new Date("2026-12-05T18:59:59.000Z"); // 23:59:59 PKT Dec 5

    expect(businessDateKey(afterMidnight, "00:00")).toBe("2026-12-06");
    expect(businessDateKey(afterMidnight, "00:00")).toBe(
      karachiDateKey(afterMidnight),
    );
    expect(businessDateKey(beforeMidnight, "00:00")).toBe("2026-12-05");
    expect(businessDateKey(beforeMidnight, "00:00")).toBe(
      karachiDateKey(beforeMidnight),
    );
  });

  it("supports other cutoff times", () => {
    const moment = new Date("2026-12-05T20:30:00.000Z"); // 01:30 PKT Dec 6

    expect(businessDateKey(moment, "02:00")).toBe("2026-12-05");
    expect(businessDateKey(moment, "01:00")).toBe("2026-12-06");
  });

  it("falls back to the default cutoff on invalid input", () => {
    const moment = new Date("2026-12-05T20:30:00.000Z"); // 01:30 PKT Dec 6

    expect(businessDateKey(moment, "bogus")).toBe(
      businessDateKey(moment, "04:00"),
    );
    expect(businessDateKey(moment, null)).toBe("2026-12-05");
    expect(normalizeDayCutoff("25:99")).toBe("04:00");
    expect(normalizeDayCutoff("16:30")).toBe("16:30");
  });
});

describe("businessDayRange", () => {
  it("returns the window from cutoff to cutoff", () => {
    const moment = new Date("2026-12-05T20:30:00.000Z"); // 01:30 PKT Dec 6

    expect(businessDayRange(moment, "04:00")).toEqual({
      startKey: "2026-12-05",
      endKey: "2026-12-06",
    });
  });
});
