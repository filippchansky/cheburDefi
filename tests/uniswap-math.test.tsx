import { describe, expect, it } from "vitest";
import { parseUnits } from "viem";

import {
  amountsForLiquidity,
  collectableAmount,
  Q96,
  Q128,
  sqrtRatioAtTick,
  stablecoinPerToken,
} from "@/protocols/uniswap/math";

const n = BigInt;

describe("Uniswap v3 integer arithmetic", () => {
  it("matches published TickMath reference vectors, including extreme ticks", () => {
    // https://github.com/Uniswap/v3-core/blob/main/test/TickMath.spec.ts
    const vectors = [
      [-887272, "4295128739"],
      [-887271, "4295343490"],
      [0, Q96.toString()],
      [887271, "1461373636630004318706518188784493106690254656249"],
      [887272, "1461446703485210103287273052203988822378723970342"],
    ] as const;
    for (const [tick, result] of vectors)
      expect(sqrtRatioAtTick(tick)).toBe(n(result));
    expect(() => sqrtRatioAtTick(887273)).toThrow();
    expect(() => sqrtRatioAtTick(1.5)).toThrow();
  });

  it("computes independently solvable quantities inside/outside and at both boundaries", () => {
    // sqrt prices 1, 2, 4 and L=1200: inside x=300, y=1200;
    // fully token0 x=900 or fully token1 y=3600.
    for (const [price, expected] of [
      [Q96 / n(2), [n(900), n(0)]],
      [Q96, [n(900), n(0)]],
      [Q96 * n(2), [n(300), n(1200)]],
      [Q96 * n(4), [n(0), n(3600)]],
      [Q96 * n(5), [n(0), n(3600)]],
    ] as const)
      expect(amountsForLiquidity(price, Q96, Q96 * n(4), n(1200))).toEqual(
        expected,
      );
    expect(amountsForLiquidity(Q96, Q96, Q96 * n(4), n(0))).toEqual([
      n(0),
      n(0),
    ]);
    expect(() => amountsForLiquidity(Q96, Q96, Q96, n(1))).toThrow();
  });

  it("preserves quantities above Number precision and rounds raw dust down", () => {
    const large = n("9007199254740993123456789");
    expect(amountsForLiquidity(Q96 * n(2), Q96, Q96 * n(4), large)).toEqual([
      large / n(4),
      large,
    ]);
    expect(amountsForLiquidity(Q96 * n(2), Q96, Q96 * n(4), n(1))).toEqual([
      n(0),
      n(1),
    ]);
  });

  it("accounts for both token orders and 18/6 decimals when displaying stablecoin per WETH", () => {
    expect(stablecoinPerToken(Q96 * n(100_000), false, 18, 6)).toBe(
      parseUnits("100", 18),
    );
    expect(
      stablecoinPerToken(Q96 / n(100_000), true, 18, 6),
    ).toBeLessThanOrEqual(parseUnits("100", 18));
    expect(
      parseUnits("100", 18) - stablecoinPerToken(Q96 / n(100_000), true, 18, 6),
    ).toBeLessThan(n(1000));
  });

  it("uses WBTC's 8 decimals and preserves the price in either token order", () => {
    expect(stablecoinPerToken(Q96 * n(20), true, 8, 6)).toBe(
      parseUnits("40000", 18),
    );
    const inverted = stablecoinPerToken(Q96 / n(20), false, 8, 6);
    expect(inverted).toBeGreaterThanOrEqual(parseUnits("40000", 18));
    expect(inverted - parseUnits("40000", 18)).toBeLessThan(n(1000));
    expect(() => stablecoinPerToken(n(0), true, 8, 6)).toThrow();
  });

  const base = {
    liquidity: n(10),
    owed: n(7),
    lastInside: Q128,
    global: Q128 * n(10),
    outsideLower: Q128 * n(2),
    outsideUpper: Q128 * n(3),
    tick: 0,
    tickLower: -60,
    tickUpper: 60,
  };
  it("adds new in-range fees to existing collectable funds", () => {
    expect(collectableAmount(base)).toBe(n(47)); // (10-2-3-1)*10 + 7
    expect(collectableAmount({ ...base, liquidity: n(0) })).toBe(n(7));
  });
  it("uses the correct fee growth below/above the range and on exact boundaries", () => {
    expect(
      collectableAmount({
        ...base,
        outsideLower: Q128 * n(5),
        outsideUpper: Q128 * n(2),
        tick: -61,
      }),
    ).toBe(n(27));
    expect(collectableAmount({ ...base, tick: 60 })).toBe(n(7));
    expect(collectableAmount({ ...base, tick: -60 })).toBe(n(47));
  });
  it("handles uint256 counter rollover and raw-unit rounding", () => {
    const modulus = n(1) << n(256);
    expect(
      collectableAmount({
        ...base,
        global: n(5),
        outsideLower: n(0),
        outsideUpper: n(0),
        lastInside: modulus - n(5),
        liquidity: Q128 - n(1),
      }),
    ).toBe(n(16));
  });
});
