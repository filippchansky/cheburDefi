import type { LiquidityPortfolio } from "@/entities/position/liquidity";
import { unavailable } from "@/entities/position/metric";
import type { PeriodSelection } from "@/entities/position/period";
import {
  MetricHint,
  MetricValue,
  subtotalText,
} from "@/features/uniswap-positions/financial-metric";
import { periodLabel } from "@/features/uniswap-positions/liquidity-period-selector";

export function LiquiditySummary({
  portfolio,
  selection,
}: {
  portfolio: LiquidityPortfolio;
  selection: PeriodSelection;
}) {
  const { summary } = portfolio;
  const confirmedEmpty = !portfolio.partial && portfolio.positions.length === 0;
  const countsPartial = portfolio.networks.some(
    (network) =>
      network.status !== "ready" ||
      (network.failedCount ?? BigInt(0)) > BigInt(0),
  );
  return (
    <section aria-label="Uniswap valuation" className="space-y-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>Total liquidity</span>
            <MetricHint
              label="Total liquidity"
              text="Current market value of assets inside supported Uniswap v3 positions. Excludes collectable funds. Independent of the selected period."
            />
          </div>
          <p
            aria-label="Total liquidity value"
            className="mt-3 break-all text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl"
          >
            {subtotalText(summary.liquidity, confirmedEmpty)}
          </p>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>Portfolio value incl. collectable</span>
            <span
              aria-label="Estimated Uniswap value"
              className="min-w-0 break-all font-medium text-foreground tabular-nums"
            >
              {portfolio.hasValue
                ? subtotalText(summary.total, confirmedEmpty)
                : "—"}
            </span>
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>Collectable funds</span>
            <MetricHint
              label="Collectable funds"
              text="Current funds available to collect. May include both fees and previously withdrawn principal. Included once in portfolio value."
            />
          </div>
          <p className="mt-3 break-all text-2xl font-semibold tabular-nums">
            {subtotalText(summary.collectable, confirmedEmpty)}
          </p>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            Fees and potentially withdrawn principal.
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>Unclaimed fees</span>
            <MetricHint
              label="Unclaimed fees"
              text="Only identifiable pure fees. A nonzero stored debt can mix principal and fees; unknown portions are excluded from a partial subtotal."
            />
          </div>
          <p className="mt-3 break-all text-2xl font-semibold tabular-nums">
            {subtotalText(summary.unclaimedFees, confirmedEmpty)}
          </p>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            {summary.unclaimedFees.valuedCount <
            summary.unclaimedFees.totalCount
              ? "Pure fees cannot be fully separated or valued."
              : "Current state · independent of period."}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px overflow-visible rounded-xl border border-border bg-border md:grid-cols-5">
        {[
          [
            "Fees earned",
            "All fee earnings during the selected period, including collected fees. Requires historical accruals.",
          ],
          [
            "Net PnL",
            "Change in value after deposits, withdrawals, collections and expenses. Requires complete period history.",
          ],
          [
            "Fee APR",
            "Fee return annualized over 365 days without compounding. Requires fee history and time-weighted liquidity.",
          ],
          [
            "Fee return",
            "Period fee earnings divided by average liquidity during the same period.",
          ],
          [
            "Daily average",
            "Period fee earnings divided by actual elapsed days, including fractional days.",
          ],
        ].map(([label, hint], index) => (
          <div
            key={label}
            className={`min-w-0 bg-card p-4 first:rounded-tl-xl md:first:rounded-l-xl ${index === 4 ? "col-span-2 rounded-b-xl md:col-span-1 md:rounded-l-none md:rounded-r-xl" : ""}`}
          >
            <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
              <span>{label}</span>
              <MetricHint
                label={label}
                text={`${hint} Selected period: ${periodLabel(selection)}.`}
              />
            </div>
            <p className="mt-2 text-lg font-medium tabular-nums">
              <MetricValue metric={unavailable("history-unavailable")} />
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {periodLabel(selection)} · history unavailable
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 px-1 text-xs text-muted-foreground">
        <span>
          {countsPartial ? "Known active positions" : "Active positions"}{" "}
          <strong className="ml-1 font-medium text-foreground tabular-nums">
            {summary.activePositions}
          </strong>
        </span>
        <span>
          Positions out of range{" "}
          <strong
            className={`ml-1 font-medium tabular-nums ${summary.outOfRangePositions ? "text-warning" : "text-foreground"}`}
          >
            {summary.outOfRangePositions}
          </strong>
        </span>
        <span>
          No liquidity{" "}
          <strong className="ml-1 font-medium text-foreground tabular-nums">
            {summary.noLiquidityPositions}
          </strong>
        </span>
        <span className="md:ml-auto">
          Current values are independent of the analysis period.
        </span>
      </div>
    </section>
  );
}
