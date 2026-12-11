"use client";

import { useState } from "react";
import { CalendarDays, ChartNoAxesCombined } from "lucide-react";

import {
  dayMs,
  resolveDateRange,
  type DateRange,
  type PeriodSelection,
} from "@/entities/position/period";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { cn } from "@/shared/lib/utils";

export function periodLabel(selection: PeriodSelection) {
  if (selection.kind === "preset") return selection.period;
  if (selection.kind === "all") return "All time";
  return `${new Date(selection.range.from).toISOString().slice(0, 10)} – ${new Date(selection.range.to - 1).toISOString().slice(0, 10)}`;
}

export function customDateRange(
  start: string,
  end: string,
  now: number,
): DateRange | undefined {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
    start > end
  )
    return;
  const from = Date.parse(`${start}T00:00:00Z`);
  const endDay = Date.parse(`${end}T00:00:00Z`);
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(endDay) ||
    new Date(from).toISOString().slice(0, 10) !== start ||
    new Date(endDay).toISOString().slice(0, 10) !== end
  )
    return;
  const range = { from, to: Math.min(endDay + dayMs, now) };
  return resolveDateRange({ kind: "custom", range }, now).status ===
    "available" && endDay <= now
    ? range
    : undefined;
}

export function LiquidityPeriodSelector({
  selection,
  onChange,
  now,
}: {
  selection: PeriodSelection;
  onChange: (selection: PeriodSelection) => void;
  now: number;
}) {
  const [custom, setCustom] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const range = customDateRange(start, end, now);
  const today = new Date(now).toISOString().slice(0, 10);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          Analysis period{" "}
          <span className="ml-1 text-foreground">
            · {periodLabel(selection)}
          </span>
        </span>
        <div
          role="group"
          aria-label="Analysis period"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1"
        >
          {(
            ["24H", "7D", "30D", "90D", "All time", "Custom range"] as const
          ).map((label) => {
            const selected =
              label === "Custom range"
                ? selection.kind === "custom"
                : label === "All time"
                  ? selection.kind === "all"
                  : selection.kind === "preset" && selection.period === label;
            return (
              <button
                key={label}
                type="button"
                aria-pressed={selected}
                className={cn(
                  "min-h-9 rounded-md px-2.5 text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                  selected &&
                    "bg-secondary font-medium text-secondary-foreground",
                )}
                onClick={() => {
                  if (label === "Custom range") {
                    setCustom((value) => !value);
                    return;
                  }
                  setCustom(false);
                  onChange(
                    label === "All time"
                      ? { kind: "all" }
                      : { kind: "preset", period: label },
                  );
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  {label === "Custom range" && (
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                  )}
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {custom && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (range) {
              onChange({ kind: "custom", range });
              setCustom(false);
            }
          }}
        >
          <label className="w-full min-w-0 space-y-1.5 text-xs sm:flex-1">
            Start date (UTC)
            <Input
              type="date"
              value={start}
              max={end || today}
              onChange={(event) => setStart(event.target.value)}
              required
            />
          </label>
          <label className="w-full min-w-0 space-y-1.5 text-xs sm:flex-1">
            End date (UTC)
            <Input
              type="date"
              value={end}
              min={start || undefined}
              max={today}
              onChange={(event) => setEnd(event.target.value)}
              required
            />
          </label>
          <Button type="submit" className="w-full sm:w-auto" disabled={!range}>
            Apply range
          </Button>
          <p className="w-full text-xs text-muted-foreground">
            End date is inclusive. Today ends at the current time. Current
            balances are independent of this period.
          </p>
          {start && end && !range && (
            <p role="alert" className="text-xs text-destructive">
              Choose a valid date range ending today or earlier.
            </p>
          )}
        </form>
      )}
    </div>
  );
}

const chartModes = {
  value: {
    label: "Portfolio value",
    description:
      "Historical portfolio valuations are not available. The current snapshot is shown in the summary above.",
  },
  cumulative: {
    label: "Cumulative fees",
    description:
      "Accumulated fee earnings require historical accruals and collections. Current collectable funds are not a fee history.",
  },
  daily: {
    label: "Daily fees",
    description:
      "Daily fee earnings require verified historical accruals. A current snapshot cannot establish daily earnings.",
  },
  pnl: {
    label: "Net PnL",
    description:
      "Historical PnL requires boundary valuations, deposits, withdrawals and expenses for this period.",
  },
} as const;

export function LiquidityPerformancePanel({
  selection,
}: {
  selection: PeriodSelection;
}) {
  const [mode, setMode] = useState<keyof typeof chartModes>("value");
  return (
    <section
      aria-label="Portfolio performance"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:px-5">
        <div>
          <h2 className="text-sm font-semibold">Portfolio performance</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {periodLabel(selection)} · historical view
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Performance chart mode"
          className="flex flex-wrap gap-1"
          onKeyDown={(event) => {
            const keys = Object.keys(chartModes) as (keyof typeof chartModes)[];
            const index = keys.indexOf(mode);
            const next =
              event.key === "ArrowRight"
                ? keys[(index + 1) % keys.length]
                : event.key === "ArrowLeft"
                  ? keys[(index + keys.length - 1) % keys.length]
                  : event.key === "Home"
                    ? keys[0]
                    : event.key === "End"
                      ? keys[keys.length - 1]
                      : undefined;
            if (next) {
              event.preventDefault();
              setMode(next);
              event.currentTarget
                .querySelector<HTMLButtonElement>(`#chart-tab-${next}`)
                ?.focus();
            }
          }}
        >
          {(Object.keys(chartModes) as (keyof typeof chartModes)[]).map(
            (key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                tabIndex={mode === key ? 0 : -1}
                aria-controls="liquidity-performance-panel"
                id={`chart-tab-${key}`}
                className={cn(
                  "min-h-9 rounded-md px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  mode === key
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-accent",
                )}
                onClick={() => setMode(key)}
              >
                {chartModes[key].label}
              </button>
            ),
          )}
        </div>
      </div>
      <div
        id="liquidity-performance-panel"
        role="tabpanel"
        aria-labelledby={`chart-tab-${mode}`}
        className="flex min-h-52 flex-col items-center justify-center px-5 py-8 text-center"
      >
        <ChartNoAxesCombined
          className="mb-3 size-7 text-muted-foreground"
          aria-hidden="true"
        />
        <h3 className="text-sm font-medium">
          {chartModes[mode].label} history unavailable
        </h3>
        <p className="mt-2 max-w-lg text-xs leading-5 text-muted-foreground">
          {chartModes[mode].description}
        </p>
        <span className="mt-4 rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground">
          Current snapshots only · no estimated history
        </span>
      </div>
    </section>
  );
}
