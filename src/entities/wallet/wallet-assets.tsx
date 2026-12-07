"use client";

import {
  ChevronDown,
  ExternalLink,
  Globe2,
  LoaderCircle,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { useId, useState } from "react";
import { formatUnits, parseUnits, type Address } from "viem";

import { AssetIcon } from "@/entities/wallet/asset-icon";
import { useWalletAssets } from "@/entities/wallet/use-wallet-assets";
import {
  assetValuation,
  formatUsd,
  walletValuation,
} from "@/entities/wallet/usd-valuation";
import { supportedChains } from "@/shared/config/chains";
import { Button } from "@/shared/ui/button";

type WalletAsset = ReturnType<typeof useWalletAssets>["assets"][number];

export function WalletAssets({ address }: { address: Address }) {
  const { assets, prices, now } = useWalletAssets(address);
  const [network, setNetwork] = useState("all");
  const [hideZeros, setHideZeros] = useState(false);
  const networkId = useId();
  const valuation = walletValuation(
    assets.map((asset) => ({
      ...asset,
      isError: asset.isError || (prices.isError && asset.value !== BigInt(0)),
    })),
    now,
  );
  const pending = assets.some((asset) => asset.isPending) || prices.isPending;
  const refreshing =
    assets.some((asset) => asset.isFetching) || prices.isFetching;
  const partial = valuation.valuedCount < valuation.totalCount;
  const hasEstimate =
    valuation.valuedCount > 0 && (!partial || valuation.usd > BigInt(0));
  const visibleAssets = assets
    .filter((asset) => network === "all" || String(asset.chain.id) === network)
    // Keep unavailable, refreshing and failed balances visible, even if a cached value is zero.
    .filter(
      (asset) =>
        !hideZeros ||
        asset.value !== BigInt(0) ||
        asset.isError ||
        asset.isFetching,
    )
    .map((asset) => ({ asset, usd: assetValuation(asset, now).usd }))
    .sort((a, b) => {
      const rank = ({ asset, usd }: typeof a) =>
        asset.value !== undefined && asset.value > BigInt(0)
          ? usd !== undefined
            ? 0
            : 1
          : asset.value === undefined || asset.isError
            ? 2
            : 3;
      const difference = rank(a) - rank(b);
      if (difference) return difference;
      if (a.usd !== undefined && b.usd !== undefined)
        return a.usd > b.usd ? -1 : a.usd < b.usd ? 1 : 0;
      return 0;
    });

  return (
    <div>
      <section
        className="pt-6 pb-4 sm:pt-8"
        aria-labelledby="wallet-value-heading"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="wallet-value-heading"
            className="text-sm text-muted-foreground"
          >
            Wallet value (USD)
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={refreshing}
            aria-label={refreshing ? "Refreshing all assets" : "Refresh all"}
            title="Refresh all balances and prices"
            onClick={() =>
              void Promise.allSettled([
                ...assets.map((asset) => asset.refetch()),
                prices.refetch(),
              ])
            }
          >
            <RefreshCw
              className={refreshing ? "motion-safe:animate-spin" : undefined}
              aria-hidden="true"
            />
          </Button>
        </div>
        <div aria-live="polite">
          <p
            aria-label="Estimated wallet value"
            className="mt-1 break-all text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl"
          >
            {hasEstimate ? `≈ ${formatUsd(valuation.usd)}` : "—"}
          </p>
          {(partial || valuation.stale) && (
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              {partial && (
                <span className="rounded-md bg-secondary px-2 py-1 text-secondary-foreground">
                  Partial estimate
                </span>
              )}
              {valuation.stale && (
                <span className="rounded-md bg-secondary px-2 py-1 text-secondary-foreground">
                  Out of date
                </span>
              )}
            </div>
          )}
          {partial && (
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {pending
                ? "Loading valuation… "
                : "Some balances or prices are unavailable. "}
              {valuation.valuedCount} of {valuation.totalCount} supported assets
              valued. Missing values are excluded.
            </p>
          )}
        </div>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          Total across Ethereum &amp; Arbitrum · Supported assets only
        </p>
        {valuation.stale && (
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Includes older data or a failed refresh. Refresh all to request
            updated balances and prices.
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-xs text-muted-foreground">
            Prices:{" "}
            <a
              href="https://defillama.com"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              DefiLlama
            </a>
          </p>
          <Button
            type="button"
            variant="ghost"
            className="px-1 text-xs text-muted-foreground"
            disabled={prices.isFetching}
            onClick={() => void prices.refetch()}
          >
            {prices.isFetching
              ? "Refreshing prices…"
              : prices.isError
                ? "Retry prices"
                : "Refresh prices"}
          </Button>
        </div>
        {prices.isError && (
          <p role="alert" className="mt-2 text-sm leading-6 text-destructive">
            {prices.data
              ? "Could not refresh prices. Previously received quotes are shown with their original timestamps."
              : "Could not load prices. Token balances remain available; try again."}
          </p>
        )}
      </section>

      <section aria-labelledby="wallet-assets-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <h2
            id="wallet-assets-heading"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground sm:px-4"
          >
            Tokens{" "}
            <span className="text-xs font-normal opacity-70">
              {visibleAssets.length}
            </span>
          </h2>
          <div className="relative min-w-0">
            <label htmlFor={networkId} className="sr-only">
              Network
            </label>
            <Globe2
              className="pointer-events-none absolute top-1/2 left-3 hidden size-4 -translate-y-1/2 text-muted-foreground min-[375px]:block"
              aria-hidden="true"
            />
            <select
              id={networkId}
              value={network}
              onChange={(event) => setNetwork(event.target.value)}
              className="h-11 max-w-full appearance-none rounded-xl border border-border bg-card pr-8 pl-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring min-[375px]:pr-9 min-[375px]:pl-9 min-[375px]:text-sm"
            >
              <option value="all">All networks</option>
              {supportedChains.map((chain) => (
                <option key={chain.id} value={chain.id}>
                  {chain.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
        </div>
        {visibleAssets.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {visibleAssets.map(({ asset }) => (
              <li key={`${asset.chain.id}:${asset.tokenAddress ?? "native"}`}>
                <AssetBalanceRow
                  address={address}
                  asset={asset}
                  now={now}
                  priceError={prices.isError}
                  pricePending={prices.isPending}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-border px-5 py-10 text-center">
            <Wallet
              className="size-6 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-medium">
              No assets match these filters
            </p>
            <p className="mt-2 max-w-xs text-xs leading-5 text-muted-foreground">
              Try another network or show zero balances.
            </p>
            <Button
              type="button"
              variant="ghost"
              className="mt-3"
              onClick={() => {
                setNetwork("all");
                setHideZeros(false);
              }}
            >
              Reset filters
            </Button>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>By value · USD</p>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={hideZeros}
              onChange={(event) => setHideZeros(event.target.checked)}
              className="size-4 rounded-sm accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            Hide zero balances
          </label>
        </div>
        <details className="mt-1 text-xs leading-5 text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded-sm py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Valuation details
          </summary>
          <p className="mt-1 max-w-prose">
            Estimate covers ETH, USDC and USDC.e across Ethereum and Arbitrum.
            Other tokens and DeFi positions are excluded. Network and
            zero-balance filters affect this list; the total always includes all
            supported assets. Market estimates are rounded to cents.
          </p>
        </details>
      </section>
    </div>
  );
}

function formatAmount(value: bigint, decimals: number) {
  const exact = formatUnits(value, decimals);
  const [whole, fraction = ""] = exact.split(".");
  const shortFraction = fraction.slice(0, 6).replace(/0+$/, "");
  if (value > BigInt(0) && whole === "0" && !shortFraction) return "<0.000001";
  return shortFraction ? `${whole}.${shortFraction}` : whole;
}

function formatQuoteUsd(usd: string) {
  const [whole, fraction] = usd.split(".");
  return `$${BigInt(whole).toLocaleString("en-US")}.${fraction.replace(/0+$/, "").padEnd(2, "0")}`;
}

function AssetBalanceRow({
  address,
  asset,
  now,
  priceError,
  pricePending,
}: {
  address: Address;
  asset: WalletAsset;
  now: number;
  priceError: boolean;
  pricePending: boolean;
}) {
  const {
    symbol,
    chain,
    tokenAddress,
    value,
    decimals,
    isPending,
    isFetching,
    isError,
    updatedAt,
    quote,
  } = asset;
  const hasData = value !== undefined;
  const label = `${symbol} on ${chain.name}`;
  const valuation = assetValuation(
    { ...asset, isError: isError || (priceError && value !== BigInt(0)) },
    now,
  );
  const validQuote = quote && quote.updatedAt <= now + 60_000;
  const rowId = useId();

  return (
    <section
      aria-label={label}
      className="overflow-hidden rounded-2xl border border-border/40 bg-wallet-surface"
    >
      <details className="group">
        <summary
          aria-label={`Details for ${label}`}
          aria-describedby={`${rowId}-amount ${rowId}-usd`}
          className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)] items-center gap-2 p-3 outline-none transition-colors hover:bg-wallet-surface-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring min-[375px]:gap-3 min-[375px]:p-4 sm:gap-4 sm:p-5 [&::-webkit-details-marker]:hidden"
        >
          <AssetIcon symbol={symbol} chainId={chain.id} />
          <span className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-x-2 gap-y-1">
            <span className="min-w-0 text-sm font-semibold min-[375px]:text-base sm:text-lg">
              {symbol}
            </span>
            <span
              aria-label="USD value"
              id={`${rowId}-usd`}
              className="min-w-0 text-right text-sm font-medium wrap-anywhere tabular-nums min-[375px]:text-base sm:text-xl"
            >
              {valuation.usd !== undefined ? (
                `≈ ${formatUsd(valuation.usd)}`
              ) : (
                <span className="text-xs font-normal text-muted-foreground">
                  {isPending || pricePending
                    ? "Loading USD value…"
                    : "USD value unavailable"}
                </span>
              )}
            </span>
            <span
              id={`${rowId}-amount`}
              className="min-w-0 truncate text-sm tabular-nums text-muted-foreground"
              title={hasData ? formatUnits(value, decimals) : undefined}
            >
              {hasData ? (
                formatAmount(value, decimals)
              ) : isPending ? (
                <span className="inline-flex items-center gap-1 text-xs">
                  <LoaderCircle
                    className="size-3 shrink-0 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                  Loading balance…
                </span>
              ) : (
                <span aria-label="Balance unavailable">—</span>
              )}
            </span>
            <span className="min-w-0 text-right text-xs wrap-anywhere tabular-nums text-muted-foreground">
              {validQuote
                ? formatUsd(parseUnits(quote.usd, 18))
                : pricePending
                  ? "Loading price…"
                  : "Price unavailable"}
            </span>
            <span className="col-span-2 flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{chain.name}</span>
              <ChevronDown
                className="size-3.5 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </span>
          </span>
        </summary>
        <div className="border-t border-border/60 px-4 pt-3 pb-4 text-xs leading-6 text-muted-foreground sm:px-5">
          {hasData && (
            <p className="break-all font-mono">
              Exact balance: {formatUnits(value, decimals)} {symbol}
            </p>
          )}
          {updatedAt > 0 && (
            <p>Balance updated {new Date(updatedAt).toLocaleString("en-GB")}</p>
          )}
          {validQuote && (
            <p>
              Price {formatQuoteUsd(quote.usd)} ·{" "}
              {new Date(quote.updatedAt).toLocaleString("en-GB")}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              className="px-2 text-xs"
              disabled={isFetching}
              onClick={() => void asset.refetch()}
              aria-label={`${isFetching ? "Refreshing" : isError ? "Retry" : "Refresh"} ${label}`}
            >
              <RefreshCw
                className={isFetching ? "motion-safe:animate-spin" : undefined}
                aria-hidden="true"
              />
              {isError ? "Try again" : "Refresh balance"}
            </Button>
            <Button asChild variant="ghost" className="px-2 text-xs">
              <a
                href={`${chain.blockExplorers.default.url}/address/${address}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`View wallet on ${chain.name} explorer`}
              >
                <ExternalLink aria-hidden="true" />
                Wallet explorer
              </a>
            </Button>
            {tokenAddress && (
              <Button asChild variant="ghost" className="px-2 text-xs">
                <a
                  href={`${chain.blockExplorers.default.url}/token/${tokenAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View ${symbol} contract on ${chain.name}`}
                >
                  <ExternalLink aria-hidden="true" />
                  Token contract
                </a>
              </Button>
            )}
          </div>
        </div>
      </details>
      {isError && (
        <p
          role="alert"
          className="border-t border-border/60 px-4 py-3 text-xs leading-5 text-destructive sm:px-5"
        >
          {hasData
            ? "Could not refresh. The displayed balance may be out of date."
            : "Could not load balance. Check your connection and try again."}
        </p>
      )}
      {valuation.stale && (
        <p className="px-4 pb-3 text-xs leading-5 text-muted-foreground sm:px-5">
          USD estimate is out of date.
        </p>
      )}
    </section>
  );
}
