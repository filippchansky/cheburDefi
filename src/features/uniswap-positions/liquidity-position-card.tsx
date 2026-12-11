import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ExternalLink,
  Pause,
  TriangleAlert,
} from "lucide-react";
import { formatUnits } from "viem";

import type { LiquidityPositionAnalytics } from "@/entities/position/liquidity";
import { ratioScale } from "@/entities/position/metric";
import type { PriceSnapshot } from "@/shared/api/asset-prices";
import { supportedChains } from "@/shared/config/chains";
import { formatPercent } from "@/shared/lib/format-percent";
import { cn } from "@/shared/lib/utils";
import {
  MetricHint,
  MetricValue,
  subtotalText,
} from "@/features/uniswap-positions/financial-metric";

export function priceText(value: bigint) {
  if (value < BigInt(10) ** BigInt(12)) return "<0.000001";
  const [whole, fraction = ""] = formatUnits(value, 18).split(".");
  const tail = fraction.slice(0, 6).replace(/0+$/, "");
  return tail ? `${whole}.${tail}` : whole;
}

export function positionPair(position: LiquidityPositionAnalytics) {
  const base = position.assets.find(
    (asset) => asset.symbol === "WETH" || asset.symbol === "WBTC",
  )!;
  return {
    base,
    quote: position.assets.find((asset) => asset.address !== base.address)!,
  };
}

function TokenMark({ symbol }: { symbol: string }) {
  const ether = symbol === "WETH";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-card text-base font-semibold",
        ether
          ? "bg-token-eth text-token-eth-foreground"
          : symbol === "WBTC"
            ? "bg-token-wbtc text-token-wbtc-foreground"
            : "bg-token-usdc text-token-usdc-foreground",
      )}
    >
      {ether ? (
        <svg viewBox="0 0 24 36" className="h-6 w-4" fill="currentColor">
          <path d="M12 0 0 20l12 7 12-7L12 0Z" opacity=".55" />
          <path d="M12 0v27l12-7L12 0ZM0 22l12 14 12-14-12 7-12-7Z" />
        </svg>
      ) : symbol === "WBTC" ? (
        "₿"
      ) : (
        "$"
      )}
    </span>
  );
}

export function PositionIdentity({
  position,
}: {
  position: LiquidityPositionAnalytics;
}) {
  const { base, quote } = positionPair(position);
  const chain = supportedChains.find(
    (chain) => chain.id === position.pool.chainId,
  )!;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="isolate flex shrink-0 -space-x-2">
        <TokenMark symbol={base.symbol} />
        <TokenMark symbol={quote.symbol} />
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold">
          {base.symbol} / {quote.symbol}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted-foreground">
          <span
            className={cn(
              "inline-block size-1.5 rounded-full",
              chain.id === 1 ? "bg-network-ethereum" : "bg-network-arbitrum",
            )}
            aria-hidden="true"
          />
          <span>{chain.name}</span>
          <span>· Uniswap v3</span>
          <span className="rounded-sm bg-secondary px-1.5 py-0.5 tabular-nums">
            {formatUnits(BigInt(position.pool.feeMillionths), 4)}%
          </span>
        </div>
      </div>
    </div>
  );
}

export function PositionStatus({
  status,
}: {
  status: LiquidityPositionAnalytics["status"];
}) {
  const Icon =
    status === "in-range"
      ? Check
      : status === "out-of-range"
        ? TriangleAlert
        : Pause;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md bg-secondary px-2 py-1 text-[11px] font-medium",
        status === "in-range"
          ? "text-success"
          : status === "out-of-range"
            ? "text-warning"
            : "text-muted-foreground",
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {status === "in-range"
        ? "In range"
        : status === "out-of-range"
          ? "Out of range"
          : "No liquidity"}
    </span>
  );
}

export function PriceRangeIndicator({
  position,
}: {
  position: LiquidityPositionAnalytics;
}) {
  const location = position.range.priceLocation;
  if (location.status === "unavailable")
    return (
      <p className="text-xs text-muted-foreground">Price range unavailable</p>
    );
  const outside =
    location.value < BigInt(0)
      ? "below"
      : location.value >= ratioScale
        ? "above"
        : "within";
  let marker = BigInt(1500) + (location.value * BigInt(7000)) / ratioScale;
  if (outside === "below" && marker >= BigInt(1500)) marker = BigInt(1450);
  if (outside === "above" && marker <= BigInt(8500)) marker = BigInt(8550);
  marker =
    marker < BigInt(200)
      ? BigInt(200)
      : marker > BigInt(9800)
        ? BigInt(9800)
        : marker;
  // Only a bounded layout coordinate is converted to Number, never a balance or price.
  const left = `${Number(marker) / 100}%`;
  return (
    <div
      aria-label={`Price ${outside === "within" ? "within range" : `${outside} range`}`}
      data-range-position={outside}
      className="space-y-2"
    >
      <div className="relative h-6" aria-hidden="true">
        <div className="absolute inset-x-0 top-2.5 h-1.5 rounded-full bg-muted" />
        <div
          className={cn(
            "absolute top-2.5 left-[15%] h-1.5 w-[70%] rounded-full",
            position.status === "in-range" ? "bg-success/40" : "bg-warning/40",
          )}
        />
        <span
          className="absolute top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left }}
        />
        <span
          className="absolute top-0 size-1.5 -translate-x-1/2 rotate-45 rounded-sm bg-foreground"
          style={{ left }}
        />
      </div>
      <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums [&>span]:min-w-0 [&>span]:break-all">
        <span>{priceText(position.price.lower)}</span>
        <span className="text-center text-muted-foreground">
          {outside === "within"
            ? "Current"
            : outside === "below"
              ? "Below range"
              : "Above range"}{" "}
          {priceText(position.price.current)}
        </span>
        <span className="text-right">{priceText(position.price.upper)}</span>
      </div>
    </div>
  );
}

export function PositionDetails({
  position,
  prices,
}: {
  position: LiquidityPositionAnalytics;
  prices?: PriceSnapshot;
}) {
  const { base, quote } = positionPair(position);
  return (
    <div className="space-y-4 text-xs">
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">
            In liquidity · {subtotalText(position.current.inLiquidity)}
          </dt>
          <dd className="mt-1 break-all tabular-nums">
            {position.assets
              .map(
                (asset) =>
                  `${formatUnits(asset.inLiquidity, asset.decimals)} ${asset.symbol}`,
              )
              .join(" + ")}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            Collectable · {subtotalText(position.current.collectable)}
          </dt>
          <dd className="mt-1 break-all tabular-nums">
            {position.assets
              .map(
                (asset) =>
                  `${formatUnits(asset.collectable, asset.decimals)} ${asset.symbol}`,
              )
              .join(" + ")}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            Range ({quote.symbol} per {base.symbol})
          </dt>
          <dd className="mt-1 tabular-nums">
            {priceText(position.price.lower)} –{" "}
            {priceText(position.price.upper)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            Current pool price ({quote.symbol} per {base.symbol})
          </dt>
          <dd className="mt-1 tabular-nums">
            {priceText(position.price.current)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Distance to lower bound</dt>
          <dd className="mt-1 inline-flex items-center gap-1 tabular-nums">
            <ArrowDownLeft className="size-3" aria-hidden="true" />
            {position.range.distanceToLower.status === "available"
              ? formatPercent(position.range.distanceToLower.value)
              : "N/A"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Distance to upper bound</dt>
          <dd className="mt-1 inline-flex items-center gap-1 tabular-nums">
            <ArrowUpRight className="size-3" aria-hidden="true" />
            {position.range.distanceToUpper.status === "available"
              ? formatPercent(position.range.distanceToUpper.value)
              : "N/A"}
          </dd>
        </div>
      </dl>
      <div className="rounded-lg bg-muted/50 p-3 leading-5 text-muted-foreground">
        <p>
          {position.reference.label} · Block{" "}
          {position.source.blockNumber.toString()} ·{" "}
          {new Date(position.source.timestamp).toLocaleString("en-GB")}
        </p>
        <p className="mt-1 break-all">Pool: {position.pool.address}</p>
        {position.assets.map((asset) => (
          <p key={asset.address} className="mt-1 break-all">
            {asset.symbol}:{" "}
            {prices?.quotes[asset.priceId]
              ? `DefiLlama $${prices.quotes[asset.priceId].usd} · ${new Date(prices.quotes[asset.priceId].updatedAt).toLocaleString("en-GB")}`
              : "Price unavailable"}
          </p>
        ))}
      </div>
      <p className="leading-5 text-muted-foreground">
        Collectable funds may include previously withdrawn principal. Position
        age and time in range require history.
      </p>
    </div>
  );
}

export function LiquidityPositionCard({
  position,
  prices,
  period,
}: {
  position: LiquidityPositionAnalytics;
  prices?: PriceSnapshot;
  period: string;
}) {
  const chain = supportedChains.find(
    (chain) => chain.id === position.pool.chainId,
  )!;
  return (
    <article
      aria-label={`${chain.name} position ${position.reference.label.replace("NFT #", "")}`}
      className="min-w-0 rounded-xl border border-border bg-card"
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <PositionIdentity position={position} />
          <PositionStatus status={position.status} />
        </div>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">Current liquidity</p>
            <p className="mt-1 break-all text-2xl font-semibold tracking-tight tabular-nums">
              {subtotalText(position.current.inLiquidity)}
            </p>
          </div>
          <div className="text-right text-xs">
            <span className="text-muted-foreground">Unclaimed fees</span>
            <p className="mt-1 font-medium tabular-nums">
              <MetricValue metric={position.unclaimedFeesUsd} />
            </p>
          </div>
        </div>
        {position.current.total.stale && (
          <p className="mt-2 text-xs text-warning">Out of date</p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-3 text-xs">
          {(
            [
              ["Fees earned", position.performance.feesEarned, false],
              ["Net PnL", position.performance.netPnl, false],
              ["Fee return", position.performance.feeReturn, true],
              ["Fee APR", position.performance.feeApr, true],
            ] as const
          ).map(([label, metric, percent]) => (
            <div key={label}>
              <p className="text-muted-foreground">
                {label} <span className="text-[10px]">· {period}</span>
              </p>
              <p className="mt-1 font-medium tabular-nums">
                <MetricValue metric={metric} percent={percent} />
              </p>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Price range</span>
            <MetricHint
              label="Price range"
              text="Quote tokens per base token. The marker remains outside the active band when the price is out of range. Distances are signed price changes to each boundary."
            />
          </div>
          <PriceRangeIndicator position={position} />
        </div>
        <div className="mt-4 flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
          <span>Age N/A</span>
          <span>Time in range N/A</span>
          <span>Fee history unavailable</span>
        </div>
      </div>
      <div className="border-t border-border px-4 py-3 sm:px-5">
        <details className="group">
          <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-2 rounded-sm text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Position details & sources
            <ChevronDown
              className="size-3.5 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="pt-4">
            <PositionDetails position={position} prices={prices} />
            <a
              href={position.reference.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-sm text-xs underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View position on explorer
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          </div>
        </details>
      </div>
    </article>
  );
}
