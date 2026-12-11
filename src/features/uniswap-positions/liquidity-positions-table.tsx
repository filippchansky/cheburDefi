"use client";

import { Fragment, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink } from "lucide-react";

import type { LiquidityPositionAnalytics } from "@/entities/position/liquidity";
import type { PriceSnapshot } from "@/shared/api/asset-prices";
import {
  MetricValue,
  subtotalText,
} from "@/features/uniswap-positions/financial-metric";
import {
  PositionDetails,
  PositionIdentity,
  PositionStatus,
  PriceRangeIndicator,
} from "@/features/uniswap-positions/liquidity-position-card";
import {
  canSortBy,
  type PositionSort,
  type PositionSortKey,
} from "@/features/uniswap-positions/position-filters";

export function LiquidityPositionsTable({
  positions,
  prices,
  sort,
  onSort,
}: {
  positions: LiquidityPositionAnalytics[];
  prices?: PriceSnapshot;
  sort: PositionSort;
  onSort: (key: PositionSortKey) => void;
}) {
  const [expanded, setExpanded] = useState<string>();
  const headings: { label: string; key?: PositionSortKey }[] = [
    { label: "Pair / Network" },
    { label: "Status" },
    { label: "Liquidity", key: "liquidity" },
    { label: "Fees earned", key: "fees" },
    { label: "Fee return", key: "return" },
    { label: "Fee APR", key: "apr" },
    { label: "Net PnL", key: "pnl" },
    { label: "Unclaimed fees", key: "unclaimed" },
    { label: "Price range" },
    { label: "Time in range", key: "time-in-range" },
    { label: "Actions" },
  ];
  return (
    <div
      role="region"
      aria-label="Positions table, scroll horizontally for more columns"
      tabIndex={0}
      className="overflow-x-auto rounded-xl border border-border bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <table className="w-full min-w-[1340px] border-collapse text-left text-xs">
        <caption className="sr-only">
          Uniswap v3 positions. Historical metrics are unavailable until history
          is connected.
        </caption>
        <thead>
          <tr className="border-b border-border bg-muted/40">
            {headings.map(({ label, key }) => (
              <th
                key={label}
                scope="col"
                className="px-4 py-3 font-medium whitespace-nowrap text-muted-foreground"
                aria-sort={
                  key && sort.key === key
                    ? sort.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : undefined
                }
              >
                {key ? (
                  <button
                    type="button"
                    className="inline-flex min-h-8 items-center gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                    aria-label={`Sort by ${label.toLowerCase()}`}
                    disabled={!canSortBy(positions, key)}
                    title={
                      !canSortBy(positions, key)
                        ? "No complete values available to sort"
                        : undefined
                    }
                    onClick={() => onSort(key)}
                  >
                    {label}
                    {sort.key === key &&
                      (sort.direction === "asc" ? (
                        <ArrowUp className="size-3" aria-hidden="true" />
                      ) : (
                        <ArrowDown className="size-3" aria-hidden="true" />
                      ))}
                  </button>
                ) : (
                  label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {positions.map((position, index) => (
            <Fragment key={position.id}>
              <tr className="border-b border-border last:border-b-0 hover:bg-muted/30">
                <th scope="row" className="min-w-60 px-4 py-4 font-normal">
                  <PositionIdentity position={position} />
                  {position.current.total.stale && (
                    <span className="mt-1 inline-block text-[11px] text-warning">
                      Out of date
                    </span>
                  )}
                </th>
                <td className="px-4 py-4">
                  <PositionStatus status={position.status} />
                </td>
                <td className="px-4 py-4 font-medium whitespace-nowrap tabular-nums">
                  {subtotalText(position.current.inLiquidity)}
                </td>
                <td className="px-4 py-4">
                  <MetricValue metric={position.performance.feesEarned} />
                </td>
                <td className="px-4 py-4">
                  <MetricValue
                    metric={position.performance.feeReturn}
                    percent
                  />
                </td>
                <td className="px-4 py-4">
                  <MetricValue metric={position.performance.feeApr} percent />
                </td>
                <td className="px-4 py-4">
                  <MetricValue metric={position.performance.netPnl} />
                </td>
                <td className="px-4 py-4 whitespace-nowrap tabular-nums">
                  <MetricValue metric={position.unclaimedFeesUsd} />
                </td>
                <td className="min-w-64 px-4 py-4">
                  <PriceRangeIndicator position={position} />
                </td>
                <td className="px-4 py-4">
                  <MetricValue
                    metric={position.performance.timeInRange}
                    percent
                  />
                </td>
                <td className="px-4 py-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Details for ${position.reference.label} on ${position.pool.chainId}`}
                      aria-expanded={expanded === position.id}
                      aria-controls={`position-row-${index}`}
                      onClick={() =>
                        setExpanded(
                          expanded === position.id ? undefined : position.id,
                        )
                      }
                      className="inline-flex size-9 items-center justify-center rounded-md border border-border outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronDown
                        className={`size-3.5 ${expanded === position.id ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    <a
                      href={position.reference.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`View ${position.reference.label} on explorer`}
                      className="inline-flex size-9 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </td>
              </tr>
              {expanded === position.id && (
                <tr
                  id={`position-row-${index}`}
                  className="border-b border-border bg-muted/20"
                >
                  <td colSpan={headings.length} className="px-5 py-5">
                    <div className="max-w-3xl">
                      <PositionDetails position={position} prices={prices} />
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
