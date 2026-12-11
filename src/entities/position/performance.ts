import {
  available,
  divideRatio,
  unavailable,
  ratioScale,
  type Metric,
} from "@/entities/position/metric";
import {
  dayMs,
  validDateRange,
  validTimestamp,
  type DateRange,
} from "@/entities/position/period";

// Valued at each event's historical USD price, not today's quote. A collection
// must be split into principal and fees by the data source before entering here.
// Only external cash flows belong here: decreaseLiquidity moves principal into
// collectable NAV and is not a principal-withdrawal until those assets leave it.
export type PositionTransaction = {
  id: string;
  at: number;
  kind:
    | "deposit"
    | "principal-withdrawal"
    | "fee-collection"
    | "gas-expense"
    | "expense";
  usd: bigint;
};

export type HistoricalPositionValue = {
  liquidityUsd: bigint;
  // All claimable assets, including principal: required for NAV continuity.
  collectableUsd: bigint;
};

// Exact evidence for one effective interval, clipped to the position's lifetime.
// Start/end NAV are immediately before the corresponding boundary. Transactions
// use [from, to). No interpolation of sparse snapshots is treated as exact history.
export type PositionPeriodEvidence = {
  period: DateRange;
  // Complete boundary valuations, external flows AND expenses for this period.
  // An unknown gas bill or missing historical quote requires complete=false.
  complete: boolean;
  start: HistoricalPositionValue;
  end: HistoricalPositionValue;
  transactions: readonly PositionTransaction[];
  // Economic earnings at accrual-time prices; never a difference of current USD NAVs.
  feesEarnedUsd?: bigint;
  // Integral of liquidity USD over milliseconds, accounting for capital changes.
  liquidityUsdMilliseconds?: bigint;
  activeMs?: number;
  inRangeMs?: number;
  hodl?: {
    liquidityUsd: bigint;
    netPnlUsd: bigint;
    // Requires the same external capital flows as LP, also after deposits/withdrawals.
    cashFlowsMatched: boolean;
  };
};

export type PositionPerformance = {
  feesEarned: Metric<bigint>;
  dailyAverageFees: Metric<bigint>;
  averageLiquidity: Metric<bigint>;
  feeReturn: Metric<bigint>;
  feeApr: Metric<bigint>;
  netPnl: Metric<bigint>;
  // Modified Dietz: cash-flow timing is accounted for; this is not an exact IRR.
  roi: Metric<bigint>;
  gasExpenses: Metric<bigint>;
  timeInRange: Metric<bigint>;
  impermanentLoss: Metric<bigint>;
  impermanentLossRatio: Metric<bigint>;
  pnlVsHodl: Metric<bigint>;
};

function missingPerformance(
  reason: "history-unavailable" | "incomplete-history" | "invalid-data",
): PositionPerformance {
  const missing = unavailable(reason);
  return {
    feesEarned: missing,
    dailyAverageFees: missing,
    averageLiquidity: missing,
    feeReturn: missing,
    feeApr: missing,
    netPnl: missing,
    roi: missing,
    gasExpenses: missing,
    timeInRange: missing,
    impermanentLoss: missing,
    impermanentLossRatio: missing,
    pnlVsHodl: missing,
  };
}

export function positionPerformance(
  evidence?: PositionPeriodEvidence,
): PositionPerformance {
  if (!evidence) return missingPerformance("history-unavailable");
  if (!evidence.complete) return missingPerformance("incomplete-history");
  const {
    period,
    start,
    end,
    transactions,
    feesEarnedUsd: fees,
    liquidityUsdMilliseconds: integral,
    activeMs,
    inRangeMs,
    hodl,
  } = evidence;
  const durationMs = period.to - period.from;
  const ids = new Set(transactions.map((transaction) => transaction.id));
  if (
    !validDateRange(period) ||
    [
      start.liquidityUsd,
      start.collectableUsd,
      end.liquidityUsd,
      end.collectableUsd,
    ].some((value) => value < BigInt(0)) ||
    (fees !== undefined && fees < BigInt(0)) ||
    (integral !== undefined && integral < BigInt(0)) ||
    ids.size !== transactions.length ||
    transactions.some(
      (transaction) =>
        !transaction.id ||
        !validTimestamp(transaction.at) ||
        transaction.at < period.from ||
        transaction.at >= period.to ||
        transaction.usd < BigInt(0),
    ) ||
    (activeMs !== undefined &&
      (!Number.isSafeInteger(activeMs) ||
        activeMs < 0 ||
        activeMs > durationMs)) ||
    (inRangeMs !== undefined &&
      (!Number.isSafeInteger(inRangeMs) ||
        inRangeMs < 0 ||
        activeMs === undefined ||
        inRangeMs > activeMs)) ||
    (hodl !== undefined && hodl.liquidityUsd < BigInt(0))
  )
    return missingPerformance("invalid-data");

  const duration = BigInt(durationMs);
  const startValue = start.liquidityUsd + start.collectableUsd;
  const endValue = end.liquidityUsd + end.collectableUsd;
  let netExternalFlow = BigInt(0);
  let weightedFlows = BigInt(0);
  let expenses = BigInt(0);
  let gasExpenses = BigInt(0);
  for (const transaction of transactions) {
    // Expenses here are paid outside the position. Costs already reflected in
    // NAV must not be supplied again, otherwise they would be deducted twice.
    if (transaction.kind === "expense" || transaction.kind === "gas-expense") {
      expenses += transaction.usd;
      if (transaction.kind === "gas-expense") gasExpenses += transaction.usd;
    } else {
      const flow =
        transaction.kind === "deposit" ? transaction.usd : -transaction.usd;
      netExternalFlow += flow;
      weightedFlows += flow * BigInt(period.to - transaction.at);
    }
  }
  const netPnl = endValue - startValue - netExternalFlow - expenses;
  // Keep the weighted denominator in USD*ms, rounding only the resulting ratio.
  const weightedCapital = startValue * duration + weightedFlows;
  const unknown = unavailable("incomplete-history");
  const matchedHodl = hodl?.cashFlowsMatched === true ? hodl : undefined;
  const il = matchedHodl
    ? end.liquidityUsd - matchedHodl.liquidityUsd
    : undefined;
  return {
    feesEarned: fees === undefined ? unknown : available(fees),
    dailyAverageFees:
      fees === undefined
        ? unknown
        : available((fees * BigInt(dayMs)) / duration),
    averageLiquidity:
      integral === undefined ? unknown : available(integral / duration),
    feeReturn:
      fees === undefined || integral === undefined
        ? unknown
        : divideRatio(fees * duration, integral),
    feeApr:
      fees === undefined || integral === undefined
        ? unknown
        : divideRatio(fees * BigInt(365 * dayMs), integral),
    netPnl: available(netPnl),
    roi:
      weightedCapital > BigInt(0)
        ? available((netPnl * duration * ratioScale) / weightedCapital)
        : unavailable("zero-denominator"),
    gasExpenses: available(gasExpenses),
    timeInRange:
      activeMs === undefined || inRangeMs === undefined
        ? unknown
        : divideRatio(BigInt(inRangeMs), BigInt(activeMs)),
    impermanentLoss: il === undefined ? unknown : available(il),
    impermanentLossRatio:
      il === undefined || !matchedHodl
        ? unknown
        : divideRatio(il, matchedHodl.liquidityUsd),
    pnlVsHodl: matchedHodl
      ? available(netPnl - matchedHodl.netPnlUsd)
      : unknown,
  };
}
