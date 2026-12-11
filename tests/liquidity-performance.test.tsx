import { describe, expect, it } from "vitest";
import { parseUnits } from "viem";

import { ratioScale } from "@/entities/position/metric";
import {
  positionPerformance,
  type PositionPeriodEvidence,
} from "@/entities/position/performance";
import { dayMs } from "@/entities/position/period";
import { positionRange } from "@/entities/position/range";
import { formatPercent } from "@/shared/lib/format-percent";
import { formatUsd } from "@/shared/lib/usd-valuation";

const usd = (value: string) => parseUnits(value, 18);
const from = Date.UTC(2026, 10, 1);
const period = { from, to: from + 10 * dayMs };
const ok = (value: bigint) => ({ status: "available", value });
const missing = { status: "unavailable", reason: "incomplete-history" };

function evidence(): PositionPeriodEvidence {
  return {
    period,
    complete: true,
    start: { liquidityUsd: usd("1000"), collectableUsd: usd("0") },
    end: { liquidityUsd: usd("980"), collectableUsd: usd("30") },
    transactions: [
      {
        id: "collection",
        at: from + 5 * dayMs,
        kind: "fee-collection",
        usd: usd("20"),
      },
      { id: "gas", at: from + 5 * dayMs, kind: "gas-expense", usd: usd("5") },
    ],
    feesEarnedUsd: usd("50"),
    liquidityUsdMilliseconds: usd("1000") * BigInt(10 * dayMs),
    activeMs: 10 * dayMs,
    inRangeMs: 8 * dayMs,
    hodl: {
      liquidityUsd: usd("1000"),
      netPnlUsd: usd("0"),
      cashFlowsMatched: true,
    },
  };
}

describe("Liquidity performance evidence", () => {
  it("keeps every historical metric unavailable without real history", () => {
    expect(
      Object.values(positionPerformance()).every(
        (metric) =>
          metric.status === "unavailable" &&
          metric.reason === "history-unavailable",
      ),
    ).toBe(true);
    expect(
      Object.values(
        positionPerformance({ ...evidence(), complete: false }),
      ).every(
        (metric) =>
          metric.status === "unavailable" &&
          metric.reason === "incomplete-history",
      ),
    ).toBe(true);
  });

  it("computes fees, mean liquidity, simple APR and daily average from one interval", () => {
    const result = positionPerformance(evidence());
    expect(result.feesEarned).toEqual(ok(usd("50")));
    expect(result.averageLiquidity).toEqual(ok(usd("1000")));
    expect(result.dailyAverageFees).toEqual(ok(usd("5")));
    expect(result.feeReturn).toEqual(ok(usd("0.05")));
    expect(result.feeApr).toEqual(ok(usd("1.825")));
    expect(result.timeInRange).toEqual(ok(usd("0.8")));
    expect(result.gasExpenses).toEqual(ok(usd("5")));
  });

  it("does not double-count collected fees or capital already moved into collectable funds", () => {
    const result = positionPerformance(evidence());
    // 980 + 30 + 20 - 1000 - 5 = 25. Earned fees are not added a second time.
    expect(result.netPnl).toEqual(ok(usd("25")));
    expect(result.impermanentLoss).toEqual(ok(usd("-20")));
    expect(result.impermanentLossRatio).toEqual(ok(usd("-0.02")));
    expect(result.pnlVsHodl).toEqual(ok(usd("25")));
    const movedPrincipal = {
      ...evidence(),
      end: { liquidityUsd: usd("780"), collectableUsd: usd("230") },
    };
    expect(positionPerformance(movedPrincipal).netPnl).toEqual(result.netPnl);
    movedPrincipal.end.collectableUsd = usd("30");
    movedPrincipal.transactions = [
      ...movedPrincipal.transactions,
      {
        id: "withdrawal",
        at: from + 7 * dayMs,
        kind: "principal-withdrawal",
        usd: usd("200"),
      },
    ];
    expect(positionPerformance(movedPrincipal).netPnl).toEqual(result.netPnl);
  });

  it("accounts for partial deposits, withdrawals and cash-flow timing in Modified Dietz ROI", () => {
    const data = evidence();
    data.transactions = [
      {
        id: "deposit",
        kind: "deposit",
        at: from + 5 * dayMs,
        usd: usd("1000"),
      },
      {
        id: "withdrawal",
        kind: "principal-withdrawal",
        at: from + 8 * dayMs,
        usd: usd("500"),
      },
    ];
    data.end = { liquidityUsd: usd("1640"), collectableUsd: BigInt(0) };
    data.liquidityUsdMilliseconds = usd("1400") * BigInt(10 * dayMs);
    const result = positionPerformance(data);
    // PnL=140, weighted capital=1000+1000*0.5-500*0.2=1400.
    expect(result.netPnl).toEqual(ok(usd("140")));
    expect(result.roi).toEqual(ok(usd("0.1")));
    expect(result.averageLiquidity).toEqual(ok(usd("1400")));
    data.transactions = [
      { id: "deposit", kind: "deposit", at: from, usd: usd("1000") },
    ];
    data.end.liquidityUsd = usd("2200");
    expect(positionPerformance(data).roi).toEqual(ok(usd("0.1")));
    data.transactions = [
      {
        id: "deposit",
        kind: "deposit",
        at: from + 5 * dayMs,
        usd: usd("1000"),
      },
    ];
    expect(positionPerformance(data).roi).toEqual(
      ok((usd("200") * ratioScale) / usd("1500")),
    );
  });

  it("handles fractional days and recently opened positions without a full-period divisor", () => {
    const data = evidence();
    data.period = { from, to: from + dayMs / 2 };
    data.transactions = [];
    data.feesEarnedUsd = usd("5");
    data.activeMs = dayMs / 2;
    data.inRangeMs = dayMs / 4;
    data.liquidityUsdMilliseconds = usd("1000") * BigInt(dayMs / 2);
    const result = positionPerformance(data);
    expect(result.dailyAverageFees).toEqual(ok(usd("10")));
    expect(result.feeApr).toEqual(ok(usd("3.65")));
    expect(result.timeInRange).toEqual(ok(usd("0.5")));
  });

  it("handles a fully closed position and negative PnL", () => {
    const data = evidence();
    data.end = { liquidityUsd: BigInt(0), collectableUsd: BigInt(0) };
    data.transactions = [
      {
        id: "principal",
        kind: "principal-withdrawal",
        at: period.to - 1,
        usd: usd("900"),
      },
      { id: "fee", kind: "fee-collection", at: period.to - 1, usd: usd("50") },
      { id: "gas", kind: "gas-expense", at: period.to - 1, usd: usd("5") },
      { id: "cost", kind: "expense", at: period.to - 1, usd: usd("2") },
    ];
    const result = positionPerformance(data);
    expect(result.netPnl).toEqual(ok(usd("-57")));
    expect(result.gasExpenses).toEqual(ok(usd("5")));
    expect(result.roi.status).toBe("available");
  });

  it("preserves known zeros while rejecting zero return denominators", () => {
    const data = evidence();
    data.start = data.end = {
      liquidityUsd: BigInt(0),
      collectableUsd: BigInt(0),
    };
    data.transactions = [];
    data.feesEarnedUsd = BigInt(0);
    data.liquidityUsdMilliseconds = BigInt(0);
    data.activeMs = data.inRangeMs = 0;
    data.hodl = {
      liquidityUsd: BigInt(0),
      netPnlUsd: BigInt(0),
      cashFlowsMatched: true,
    };
    const result = positionPerformance(data);
    expect(result.feesEarned).toEqual(ok(BigInt(0)));
    expect(result.netPnl).toEqual(ok(BigInt(0)));
    for (const metric of [
      result.feeReturn,
      result.feeApr,
      result.roi,
      result.timeInRange,
      result.impermanentLossRatio,
    ])
      expect(metric).toEqual({
        status: "unavailable",
        reason: "zero-denominator",
      });
  });

  it("does not infer fees, average capital, HODL or time in range from endpoints", () => {
    const data = evidence();
    delete data.feesEarnedUsd;
    delete data.liquidityUsdMilliseconds;
    delete data.activeMs;
    delete data.inRangeMs;
    delete data.hodl;
    const result = positionPerformance(data);
    for (const metric of [
      result.feesEarned,
      result.dailyAverageFees,
      result.feeApr,
      result.timeInRange,
      result.impermanentLoss,
      result.pnlVsHodl,
    ])
      expect(metric).toEqual(missing);
    expect(result.netPnl).toEqual(ok(usd("25")));
    data.hodl = {
      liquidityUsd: usd("1100"),
      netPnlUsd: usd("100"),
      cashFlowsMatched: false,
    };
    expect(positionPerformance(data).pnlVsHodl).toEqual(missing);
  });

  it("preserves capital beyond Number precision", () => {
    const data = evidence();
    const large = usd("900719925474099312345");
    data.start = { liquidityUsd: large, collectableUsd: BigInt(0) };
    data.end = { liquidityUsd: large + usd("0.01"), collectableUsd: BigInt(0) };
    data.transactions = [];
    expect(positionPerformance(data).netPnl).toEqual(ok(usd("0.01")));
  });

  it.each([
    "empty-period",
    "negative-value",
    "duplicate-flow",
    "outside-flow",
    "negative-flow",
    "invalid-active",
    "invalid-in-range",
  ] as const)("rejects corrupt evidence: %s", (failure) => {
    const data = evidence();
    if (failure === "empty-period") data.period = { from, to: from };
    if (failure === "negative-value") data.start.liquidityUsd = -BigInt(1);
    if (failure === "duplicate-flow")
      data.transactions = [data.transactions[0], data.transactions[0]];
    if (failure === "outside-flow")
      data.transactions = [{ ...data.transactions[0], at: period.to }];
    if (failure === "negative-flow")
      data.transactions = [{ ...data.transactions[0], usd: -BigInt(1) }];
    if (failure === "invalid-active") data.activeMs = 11 * dayMs;
    if (failure === "invalid-in-range") data.inRangeMs = 11 * dayMs;
    expect(
      Object.values(positionPerformance(data)).every(
        (metric) =>
          metric.status === "unavailable" && metric.reason === "invalid-data",
      ),
    ).toBe(true);
  });
});

describe("Current range and signed financial formatting", () => {
  it("keeps signed distances and a marker outside the active interval", () => {
    const inside = positionRange(usd("80"), usd("120"), usd("100"));
    expect(inside.distanceToLower).toEqual(ok(usd("-0.2")));
    expect(inside.distanceToUpper).toEqual(ok(usd("0.2")));
    expect(inside.width).toEqual(ok(usd("0.5")));
    expect(inside.priceLocation).toEqual(ok(usd("0.5")));
    expect(
      positionRange(usd("80"), usd("120"), usd("60")).priceLocation,
    ).toEqual(ok(usd("-0.5")));
    expect(
      positionRange(usd("80"), usd("120"), usd("140")).priceLocation,
    ).toEqual(ok(usd("1.5")));
    expect(
      positionRange(usd("80"), usd("120"), usd("120")).priceLocation,
    ).toEqual(ok(ratioScale));
    expect(positionRange(BigInt(0), usd("120"), usd("100")).width.status).toBe(
      "unavailable",
    );
  });

  it("formats negative USD with symmetric rounding and keeps dust distinct from zero", () => {
    expect(formatUsd(usd("-1234.565"))).toBe("-$1,234.57");
    expect(formatUsd(usd("-0.001"))).toBe("-<$0.01");
    expect(formatUsd(usd("0"))).toBe("$0.00");
  });

  it("formats bigint ratios as signed percentages without float conversion", () => {
    expect(formatPercent(usd("1.825"))).toBe("182.50%");
    expect(formatPercent(usd("-0.01235"))).toBe("-1.24%");
    expect(formatPercent(BigInt(0))).toBe("0.00%");
    expect(formatPercent(usd("9007199254740993"), 0)).toBe(
      "900,719,925,474,099,300%",
    );
    expect(() => formatPercent(BigInt(0), 7)).toThrow();
  });
});
