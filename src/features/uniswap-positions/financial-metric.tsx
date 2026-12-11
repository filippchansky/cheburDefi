"use client";

import { Info } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";

import type { LiquidityUsdSubtotal } from "@/entities/position/liquidity";
import type { Metric, UnavailableReason } from "@/entities/position/metric";
import { formatPercent } from "@/shared/lib/format-percent";
import { formatUsd } from "@/shared/lib/usd-valuation";

const explanations: Record<UnavailableReason, string> = {
  "history-unavailable":
    "Historical data is not connected. A current snapshot cannot establish earnings or returns.",
  "incomplete-history":
    "The selected period does not have enough verified historical data.",
  "unknown-open-date":
    "The opening date is not available from the current snapshot.",
  "mixed-principal-and-fees":
    "Collectable funds may include withdrawn principal. Pure fees cannot be separated from stored debt without history.",
  "missing-price": "A required market quote is unavailable.",
  "zero-denominator":
    "This ratio cannot be calculated with a non-positive denominator.",
  "invalid-data": "The available data cannot support a valid calculation.",
  "no-overlap":
    "The selected period does not overlap this position's lifetime.",
};

export function MetricHint({ label, text }: { label: string; text: string }) {
  const id = useId();
  const [anchor, setAnchor] = useState<{ left: number; top: number }>();
  const open = anchor !== undefined;
  const show = (element: Element) => {
    const rect = element.getBoundingClientRect();
    const width = Math.min(224, window.innerWidth - 32);
    setAnchor({
      left: Math.max(
        16,
        Math.min(rect.right - width, window.innerWidth - width - 16),
      ),
      top:
        rect.bottom + 160 < window.innerHeight
          ? rect.bottom + 8
          : Math.max(16, rect.top - 160),
    });
  };
  useEffect(() => {
    if (!open) return;
    const close = () => setAnchor(undefined);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  return (
    <span
      className="relative inline-flex shrink-0"
      onMouseEnter={(event) => show(event.currentTarget)}
      onMouseLeave={() => setAnchor(undefined)}
    >
      <button
        type="button"
        className="inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`About ${label}`}
        aria-describedby={open ? id : undefined}
        onFocus={(event) => show(event.currentTarget)}
        onBlur={() => setAnchor(undefined)}
        onClick={(event) => show(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setAnchor(undefined);
        }}
      >
        <Info className="size-3.5" aria-hidden="true" />
      </button>
      {anchor &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            className="fixed z-50 w-56 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-popover p-3 text-left text-xs leading-5 font-normal text-popover-foreground shadow-sm"
            style={{ left: anchor.left, top: anchor.top }}
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}

export function MetricValue({
  metric,
  percent = false,
}: {
  metric: Metric<bigint>;
  percent?: boolean;
}) {
  if (metric.status === "unavailable")
    return (
      <span className="inline-flex items-center gap-1">
        <span>N/A</span>
        <MetricHint
          label="unavailable value"
          text={explanations[metric.reason]}
        />
      </span>
    );
  return (
    <span className={metric.value < BigInt(0) ? "text-destructive" : undefined}>
      {percent ? formatPercent(metric.value) : `≈ ${formatUsd(metric.value)}`}
    </span>
  );
}

export function subtotalText(
  value: LiquidityUsdSubtotal,
  confirmedEmpty = false,
) {
  if (!value.valuedCount && !confirmedEmpty) return "N/A";
  return `≈ ${formatUsd(value.usd)}${value.valuedCount < value.totalCount ? " (partial)" : ""}`;
}
