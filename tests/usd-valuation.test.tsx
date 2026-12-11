import { describe, expect, it } from "vitest";
import { parseUnits } from "viem";

import {
  assetValuation,
  formatUsd,
  sumValuation as walletValuation,
  valueInUsd,
} from "@/shared/lib/usd-valuation";

const now = 1_800_000_000_000;
const quote = { usd: "0.98000000", updatedAt: now };
const balance = {
  value: BigInt("100123456"),
  decimals: 6,
  updatedAt: now,
  isError: false,
  quote,
};

describe("USD financial arithmetic", () => {
  it("multiplies raw token units without converting balances to floating point", () => {
    expect(valueInUsd(balance.value, 6, quote)).toBe(
      parseUnits("98.12098688", 18),
    );
    expect(
      valueInUsd(BigInt("9007199254740993000001"), 6, {
        usd: "1.00000000",
        updatedAt: now,
      }),
    ).toBe(parseUnits("9007199254740993.000001", 18));
    expect(formatUsd(parseUnits("9007199254740993.000001", 18))).toBe(
      "$9,007,199,254,740,993.00",
    );
  });

  it("preserves dust and distinguishes it from zero", () => {
    const dust = valueInUsd(BigInt(1), 18, {
      usd: "2000.00000000",
      updatedAt: now,
    });
    expect(dust).toBeGreaterThan(BigInt(0));
    expect(formatUsd(dust)).toBe("<$0.01");
    expect(formatUsd(BigInt(0))).toBe("$0.00");
  });

  it("sums at full precision before rounding to cents", () => {
    const item = {
      ...balance,
      value: BigInt("1005000"),
      quote: { ...quote, usd: "1.00000000" },
    };
    const total = walletValuation([item, item], now);
    expect(formatUsd(assetValuation(item, now).usd!)).toBe("$1.01");
    expect(formatUsd(total.usd)).toBe("$2.01");
    expect(total.valuedCount).toBe(2);
  });

  it("excludes unknown balances and missing/future prices, while zero needs no quote", () => {
    const total = walletValuation(
      [
        balance,
        { ...balance, value: undefined },
        { ...balance, quote: undefined },
        { ...balance, quote: { ...quote, updatedAt: now + 120_000 } },
        { ...balance, value: BigInt(0), quote: undefined },
      ],
      now,
    );
    expect(total.valuedCount).toBe(2);
    expect(total.totalCount).toBe(5);
    expect(total.usd).toBe(valueInUsd(balance.value, 6, quote));
  });

  it("marks old balances, old quotes and failed refreshes as stale without discarding known values", () => {
    for (const item of [
      { ...balance, updatedAt: now - 16 * 60_000 },
      { ...balance, quote: { ...quote, updatedAt: now - 16 * 60_000 } },
      { ...balance, isError: true },
    ]) {
      expect(assetValuation(item, now)).toEqual({
        usd: parseUnits("98.12098688", 18),
        stale: true,
      });
    }
  });
});
