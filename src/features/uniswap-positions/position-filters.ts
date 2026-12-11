import type { LiquidityPositionAnalytics } from "@/entities/position/liquidity";

export type PositionSortKey =
  | "liquidity"
  | "collectable"
  | "unclaimed"
  | "fees"
  | "return"
  | "apr"
  | "pnl"
  | "age"
  | "time-in-range";
export type PositionFilters = {
  network: string;
  protocol: string;
  token: string;
  status: "all" | LiquidityPositionAnalytics["status"];
  lifecycle: "all" | "active" | "closed";
  search: string;
};
export type PositionSort = { key: PositionSortKey; direction: "asc" | "desc" };
export const initialFilters: PositionFilters = {
  network: "all",
  protocol: "all",
  token: "all",
  status: "all",
  lifecycle: "all",
  search: "",
};

function sortableValue(
  position: LiquidityPositionAnalytics,
  key: PositionSortKey,
): bigint | undefined {
  if (key === "liquidity" || key === "collectable") {
    const value =
      position.current[key === "liquidity" ? "inLiquidity" : "collectable"];
    // Unknown or partial USD estimates cannot be ranked as complete values.
    return value.valuedCount === value.totalCount ? value.usd : undefined;
  }
  const metric =
    key === "unclaimed"
      ? position.unclaimedFeesUsd
      : key === "fees"
        ? position.performance.feesEarned
        : key === "apr"
          ? position.performance.feeApr
          : key === "return"
            ? position.performance.feeReturn
            : key === "time-in-range"
              ? position.performance.timeInRange
              : key === "pnl"
                ? position.performance.netPnl
                : position.ageMs;
  return metric.status === "available" ? BigInt(metric.value) : undefined;
}

export function selectPositions(
  positions: readonly LiquidityPositionAnalytics[],
  filters: PositionFilters,
  sort: PositionSort,
) {
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[\s/]+/g, "");
  const search = normalize(filters.search);
  return positions
    .filter((position) => {
      if (filters.lifecycle === "closed") return false; // Current NFT snapshots cannot prove closure.
      return (
        (filters.lifecycle !== "active" ||
          position.status !== "no-liquidity") &&
        (filters.network === "all" ||
          String(position.pool.chainId) === filters.network) &&
        (filters.protocol === "all" ||
          position.pool.protocol === filters.protocol) &&
        (filters.token === "all" ||
          position.assets.some((asset) => asset.symbol === filters.token)) &&
        (filters.status === "all" || position.status === filters.status) &&
        (!search ||
          normalize(
            `${position.assets.map((asset) => asset.symbol).join("/")} ${[
              ...position.assets,
            ]
              .reverse()
              .map((asset) => asset.symbol)
              .join("/")} ${position.reference.label} ${position.pool.address}`,
          ).includes(search))
      );
    })
    .sort((a, b) => {
      const left = sortableValue(a, sort.key);
      const right = sortableValue(b, sort.key);
      // N/A always sorts last, including ascending order. Preserve stable identity ties.
      if (left === undefined && right !== undefined) return 1;
      if (right === undefined && left !== undefined) return -1;
      if (left !== undefined && right !== undefined && left !== right)
        return (left < right ? -1 : 1) * (sort.direction === "asc" ? 1 : -1);
      return a.id.localeCompare(b.id);
    });
}

export function canSortBy(
  positions: readonly LiquidityPositionAnalytics[],
  key: PositionSortKey,
) {
  return positions.some(
    (position) => sortableValue(position, key) !== undefined,
  );
}
