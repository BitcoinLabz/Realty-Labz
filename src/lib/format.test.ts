import { describe, expect, it } from "vitest";
import { formatCompactCurrency } from "./format";

describe("formatCompactCurrency", () => {
  it("keeps small amounts whole-dollar", () => {
    expect(formatCompactCurrency(950)).toBe("$950");
    expect(formatCompactCurrency(9999.4)).toBe("$9,999");
    expect(formatCompactCurrency(-1824.61)).toBe("-$1,825");
  });

  it("shortens thousands and millions", () => {
    expect(formatCompactCurrency(18_450)).toBe("$18K");
    expect(formatCompactCurrency(185_000)).toBe("$185K");
    expect(formatCompactCurrency(1_250_000)).toBe("$1.3M");
    expect(formatCompactCurrency(2_000_000)).toBe("$2M");
    expect(formatCompactCurrency(12_400_000)).toBe("$12M");
  });
});
