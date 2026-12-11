import { ArrowDown, ArrowUp, LayoutGrid, Search, Table2 } from "lucide-react";

import type { LiquidityPositionAnalytics } from "@/entities/position/liquidity";
import {
  canSortBy,
  initialFilters,
  type PositionFilters,
  type PositionSort,
  type PositionSortKey,
} from "@/features/uniswap-positions/position-filters";
import type { LiquidityView } from "@/features/uniswap-positions/use-liquidity-view";
import { supportedChains } from "@/shared/config/chains";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

const selectClass =
  "h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function LiquidityPositionsToolbar({
  positions,
  shown,
  filters,
  setFilters,
  sort,
  setSort,
  view,
  setView,
}: {
  positions: LiquidityPositionAnalytics[];
  shown: number;
  filters: PositionFilters;
  setFilters: (filters: PositionFilters) => void;
  sort: PositionSort;
  setSort: (sort: PositionSort) => void;
  view: LiquidityView;
  setView: (view: LiquidityView) => void;
}) {
  const tokens = [
    ...new Set(
      positions.flatMap((position) =>
        position.assets.map((asset) => asset.symbol),
      ),
    ),
  ].sort();
  const update = <K extends keyof PositionFilters>(
    key: K,
    value: PositionFilters[K],
  ) => setFilters({ ...filters, [key]: value });
  const filtered = Object.entries(filters).some(
    ([key, value]) => value !== initialFilters[key as keyof PositionFilters],
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-lg font-semibold">Your positions</h2>
          <span aria-live="polite" className="text-xs text-muted-foreground">
            {shown} shown / {positions.length} loaded
          </span>
        </div>
        <div
          role="group"
          aria-label="Position view"
          className="flex rounded-lg border border-border bg-card p-1"
        >
          {(
            [
              ["cards", LayoutGrid, "Cards view"],
              ["table", Table2, "Table view"],
            ] as const
          ).map(([key, Icon, label]) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                view === key
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:bg-accent",
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span className="hidden min-[440px]:inline">
                {key === "cards" ? "Cards" : "Table"}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-3 min-[1100px]:grid-cols-5">
          <FilterSelect
            label="Network"
            value={filters.network}
            onChange={(value) => update("network", value)}
            options={[
              ["all", "All networks"],
              ...supportedChains.map(
                (chain) => [String(chain.id), chain.name] as [string, string],
              ),
            ]}
          />
          <FilterSelect
            label="Protocol"
            value={filters.protocol}
            onChange={(value) => update("protocol", value)}
            options={[
              ["all", "All protocols"],
              ["uniswap-v3", "Uniswap v3"],
            ]}
          />
          <FilterSelect
            label="Token"
            value={filters.token}
            onChange={(value) => update("token", value)}
            options={[
              ["all", "All tokens"],
              ...tokens.map((token) => [token, token] as [string, string]),
            ]}
          />
          <FilterSelect
            label="Status"
            value={filters.status}
            onChange={(value) =>
              update("status", value as PositionFilters["status"])
            }
            options={[
              ["all", "All statuses"],
              ["in-range", "In range"],
              ["out-of-range", "Out of range"],
              ["no-liquidity", "No liquidity"],
            ]}
          />
          <FilterSelect
            label="Position lifecycle"
            value={filters.lifecycle}
            onChange={(value) =>
              update("lifecycle", value as PositionFilters["lifecycle"])
            }
            options={[
              ["all", "All held NFTs"],
              ["active", "Active liquidity"],
              ["closed", "Closed positions"],
            ]}
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="w-full min-w-0 text-xs sm:flex-1">
            <span className="sr-only">Search positions</span>
            <span className="relative block">
              <Search
                className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                className="pl-9"
                placeholder="Search pair, NFT or pool address"
                value={filters.search}
                onChange={(event) => update("search", event.target.value)}
              />
            </span>
          </label>
          <div className="flex w-full min-w-0 items-end gap-2 sm:w-auto">
            <select
              aria-label="Sort positions"
              value={sort.key}
              onChange={(event) =>
                setSort({
                  key: event.target.value as PositionSortKey,
                  direction: "desc",
                })
              }
              className={selectClass}
            >
              {(
                [
                  ["liquidity", "Liquidity value"],
                  ["collectable", "Collectable funds"],
                  ["unclaimed", "Unclaimed fees"],
                  ["fees", "Fees earned · needs history"],
                  ["apr", "Fee APR · needs history"],
                  ["return", "Fee return · needs history"],
                  ["time-in-range", "Time in range · needs history"],
                  ["pnl", "Net PnL · needs history"],
                  ["age", "Position age · needs history"],
                ] as const
              ).map(([key, label]) => (
                <option
                  key={key}
                  value={key}
                  disabled={key !== "liquidity" && !canSortBy(positions, key)}
                >
                  {label}
                </option>
              ))}
            </select>
            <Button
              variant="ghost"
              size="icon"
              className="border border-border"
              aria-label={`Sort ${sort.direction === "desc" ? "ascending" : "descending"}`}
              disabled={!canSortBy(positions, sort.key)}
              onClick={() =>
                setSort({
                  ...sort,
                  direction: sort.direction === "desc" ? "asc" : "desc",
                })
              }
            >
              {sort.direction === "desc" ? (
                <ArrowDown aria-hidden="true" />
              ) : (
                <ArrowUp aria-hidden="true" />
              )}
            </Button>
          </div>
          {filtered && (
            <Button
              variant="ghost"
              className="text-xs"
              onClick={() => setFilters(initialFilters)}
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <label className="min-w-0 space-y-1.5 text-[11px] text-muted-foreground">
      <span>{label}</span>
      <select
        className={selectClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
