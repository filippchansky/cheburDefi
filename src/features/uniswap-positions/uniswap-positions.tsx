"use client";

import Link from "next/link";
import { useState } from "react";
import { Layers3, ListFilter, RefreshCw, Wallet } from "lucide-react";
import type { Address } from "viem";

import {
  defaultPeriod,
  type PeriodSelection,
} from "@/entities/position/period";
import { useActiveWallet } from "@/entities/wallet/use-active-wallet";
import {
  LiquidityPeriodSelector,
  LiquidityPerformancePanel,
  periodLabel,
} from "@/features/uniswap-positions/liquidity-period-selector";
import { LiquidityPositionCard } from "@/features/uniswap-positions/liquidity-position-card";
import { LiquidityPositionsTable } from "@/features/uniswap-positions/liquidity-positions-table";
import { LiquidityPositionsToolbar } from "@/features/uniswap-positions/liquidity-positions-toolbar";
import { LiquiditySummary } from "@/features/uniswap-positions/liquidity-summary";
import {
  initialFilters,
  selectPositions,
  type PositionFilters,
  type PositionSort,
  type PositionSortKey,
} from "@/features/uniswap-positions/position-filters";
import { useLiquidityView } from "@/features/uniswap-positions/use-liquidity-view";
import { useUniswapPositions } from "@/features/uniswap-positions/use-uniswap-positions";
import { supportedChains } from "@/shared/config/chains";
import { Button } from "@/shared/ui/button";

function PageHeading() {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        <Layers3 className="size-3.5" aria-hidden="true" />
        Uniswap v3 · Read-only
      </div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        Liquidity Pools
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
        Your liquidity, ranges and collectable funds across Ethereum and
        Arbitrum.
      </p>
    </div>
  );
}

export function UniswapPositions() {
  const wallet = useActiveWallet();
  if (wallet.loading)
    return (
      <div className="w-full max-w-7xl">
        <PageHeading />
        <p role="status" className="mt-8 text-sm text-muted-foreground">
          Loading selected wallet…
        </p>
        <PositionSkeletons />
      </div>
    );
  if (!wallet.address)
    return (
      <div className="w-full max-w-7xl">
        <PageHeading />
        <div className="mt-8 flex min-h-72 flex-col items-center justify-center rounded-xl border border-border bg-card px-5 py-12 text-center">
          <Wallet
            className="mb-4 size-8 text-muted-foreground"
            aria-hidden="true"
          />
          <h2 className="text-lg font-medium">
            Select a wallet to get started
          </h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
            Connect a wallet or select an address to view its positions.
          </p>
          <Button asChild className="mt-5">
            <Link href="/wallets">Manage wallets</Link>
          </Button>
          <p className="mt-5 text-xs text-muted-foreground">
            Public onchain data · no signature required
          </p>
        </div>
      </div>
    );
  return (
    <PositionsForAddress
      key={wallet.address.toLowerCase()}
      address={wallet.address}
      name={wallet.name}
    />
  );
}

function PositionsForAddress({
  address,
  name,
}: {
  address: Address;
  name?: string;
}) {
  const { networks, prices, now, portfolio } = useUniswapPositions(address);
  const [period, setPeriod] = useState<PeriodSelection>(defaultPeriod);
  const [filters, setFilters] = useState<PositionFilters>(initialFilters);
  const [sort, setSort] = useState<PositionSort>({
    key: "liquidity",
    direction: "desc",
  });
  const [view, setView] = useLiquidityView();
  const refreshing =
    networks.some((network) => network.isFetching) || prices.isFetching;
  const loading = networks.every((network) => network.isPending);
  const positions = selectPositions(portfolio.positions, filters, sort);
  const toggleSort = (key: PositionSortKey) =>
    setSort((current) => ({
      key,
      direction:
        current.key === key && current.direction === "desc" ? "asc" : "desc",
    }));
  const timestamps = portfolio.networks.flatMap((network) =>
    network.timestamp === undefined ? [] : [network.timestamp],
  );
  const filtered = Object.entries(filters).some(
    ([key, value]) => value !== initialFilters[key as keyof PositionFilters],
  );
  return (
    <div className="w-full max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <PageHeading />
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {name ?? "Selected wallet"}
            </span>
            <span className="break-all font-mono" title={address}>
              {address}
            </span>
            <Link
              href="/wallets"
              className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Change wallet
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[11px] text-muted-foreground">
            {timestamps.length
              ? `Snapshots as of ${new Date(Math.min(...timestamps)).toLocaleString("en-GB")}`
              : "Awaiting live data"}
          </span>
          <Button
            variant="ghost"
            className="border border-border bg-card"
            disabled={refreshing}
            onClick={() =>
              void Promise.allSettled([
                ...networks.map((network) => network.refetch()),
                prices.refetch(),
              ])
            }
            aria-label="Refresh positions and prices"
          >
            <RefreshCw
              className={refreshing ? "motion-safe:animate-spin" : undefined}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </Button>
        </div>
      </header>
      <LiquidityPeriodSelector
        selection={period}
        onChange={setPeriod}
        now={now}
      />
      <div
        className="flex flex-wrap items-center gap-2 text-xs"
        aria-live="polite"
      >
        {refreshing && (
          <span role="status" className="text-muted-foreground">
            Updating positions and prices…
          </span>
        )}
        {portfolio.partial && (
          <span className="rounded-md bg-secondary px-2 py-1">
            Partial estimate
          </span>
        )}
        {portfolio.stale && (
          <span className="rounded-md bg-secondary px-2 py-1 text-warning">
            Out of date
          </span>
        )}
        {portfolio.partial && (
          <span className="text-muted-foreground">
            Unavailable positions and prices are excluded from the known
            subtotal.
          </span>
        )}
      </div>
      {portfolio.networks.map((network, index) => {
        const query = networks[index];
        const chain = supportedChains[index];
        return query.isError ||
          (network.failedCount ?? BigInt(0)) > BigInt(0) ? (
          <p
            key={chain.id}
            role="alert"
            className="rounded-lg border border-border bg-card px-4 py-3 text-xs leading-5 text-destructive"
          >
            {query.isError ? (
              <>
                Could not load {chain.name} positions.{" "}
                {query.data
                  ? "Previous snapshot is shown and may be out of date."
                  : "Refresh to try again."}
              </>
            ) : (
              <>
                {network.failedCount?.toString()} {chain.name} NFT positions
                could not be read. This network is incomplete; refresh to retry.
              </>
            )}
          </p>
        ) : null;
      })}
      <LiquiditySummary portfolio={portfolio} selection={period} />
      {prices.isError && (
        <p
          role="alert"
          className="rounded-lg border border-border bg-card px-4 py-3 text-xs text-destructive"
        >
          Could not refresh prices.{" "}
          {prices.data
            ? "Previous quotes retain their original timestamps."
            : "Token quantities remain available."}
        </p>
      )}
      <LiquidityPerformancePanel selection={period} />
      <section aria-label="Your positions" className="space-y-4">
        <LiquidityPositionsToolbar
          positions={portfolio.positions}
          shown={positions.length}
          filters={filters}
          setFilters={setFilters}
          sort={sort}
          setSort={setSort}
          view={view}
          setView={setView}
        />
        {filters.lifecycle === "closed" ? (
          <EmptyState
            title="Closed position history is unavailable"
            text="Current snapshots enumerate NFTs held by this address. They cannot establish closure dates or recover burned and transferred positions. Zero liquidity is shown separately."
          />
        ) : loading ? (
          <PositionSkeletons />
        ) : positions.length ? (
          view === "cards" ? (
            <div className="grid items-start gap-4 min-[1100px]:grid-cols-2">
              {positions.map((position) => (
                <LiquidityPositionCard
                  key={position.id}
                  position={position}
                  prices={prices.data}
                  period={periodLabel(period)}
                />
              ))}
            </div>
          ) : (
            <LiquidityPositionsTable
              positions={positions}
              prices={prices.data}
              sort={sort}
              onSort={toggleSort}
            />
          )
        ) : filtered ? (
          <EmptyState
            title="No matching positions"
            text="Try another network, token or status, or clear your filters."
            onClear={() => setFilters(initialFilters)}
          />
        ) : (
          <EmptyState
            title={
              portfolio.networks.some((network) => network.status !== "ready")
                ? "Positions are not fully available"
                : "No supported positions found"
            }
            text="Only directly held Uniswap v3 NFTs in WETH/USDC and WBTC/USDC on Ethereum and Arbitrum, plus their USDC.e pairs on Arbitrum, are covered."
          />
        )}
      </section>
      <details className="rounded-xl border border-border bg-card px-4 py-3">
        <summary className="min-h-8 cursor-pointer rounded-sm text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Network snapshots & coverage
        </summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {portfolio.networks.map((network) => {
            const chain = supportedChains.find(
              (chain) => chain.id === network.chainId,
            )!;
            const query =
              networks[
                supportedChains.findIndex((item) => item.id === network.chainId)
              ];
            return (
              <section
                key={chain.id}
                aria-label={`${chain.name} positions`}
                className="min-w-0 rounded-lg bg-muted/40 p-3 text-xs leading-5"
              >
                <h3 className="font-medium">{chain.name}</h3>
                {query.isPending && (
                  <p role="status" className="mt-1 text-muted-foreground">
                    Loading positions…
                  </p>
                )}
                {query.isError && (
                  <p className="mt-1 text-warning">Snapshot refresh failed.</p>
                )}
                {network.timestamp !== undefined && (
                  <p className="mt-1 text-muted-foreground">
                    Block {network.blockNumber?.toString()} ·{" "}
                    {new Date(network.timestamp).toLocaleString("en-GB")}
                  </p>
                )}
                {(network.failedCount ?? BigInt(0)) > BigInt(0) && (
                  <p className="mt-1 text-destructive">
                    {network.failedCount?.toString()} NFT positions could not be
                    read. This network is incomplete; refresh to retry.
                  </p>
                )}
                {network.status === "ready" &&
                  !portfolio.positions.some(
                    (position) => position.pool.chainId === chain.id,
                  ) && (
                    <p className="mt-1 text-muted-foreground">
                      {(network.failedCount ?? BigInt(0)) > BigInt(0)
                        ? "No supported positions loaded yet."
                        : "No funded positions in the supported pairs on this address."}
                    </p>
                  )}
                {network.status === "ready" && (
                  <p className="mt-1 text-muted-foreground">
                    Excluded: {network.unsupportedCount?.toString()} other pairs
                    · {network.emptyCount?.toString()} empty NFTs.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      </details>
      <footer className="border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
        <p>
          Only Uniswap v3 NFTs held directly by this address are covered.
          Staking, vaults and closed-position history are outside this view.
          Collectable funds can include previously withdrawn principal and fees.
          Estimates exclude gas and sale costs.
        </p>
        <p className="mt-2">
          Prices:{" "}
          <a
            href="https://defillama.com"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            DefiLlama
          </a>{" "}
          · Read-only RPC snapshots · No signatures or transactions
        </p>
      </footer>
    </div>
  );
}

function EmptyState({
  title,
  text,
  onClear,
}: {
  title: string;
  text: string;
  onClear?: () => void;
}) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center rounded-xl border border-border bg-card p-6 text-center">
      <ListFilter
        className="mb-3 size-6 text-muted-foreground"
        aria-hidden="true"
      />
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="mt-2 max-w-lg text-xs leading-5 text-muted-foreground">
        {text}
      </p>
      {onClear && (
        <Button variant="ghost" className="mt-3" onClick={onClear}>
          Reset filters
        </Button>
      )}
    </div>
  );
}
function PositionSkeletons() {
  return (
    <div
      aria-label="Loading position cards"
      className="mt-4 grid gap-4 min-[1100px]:grid-cols-2"
    >
      {[0, 1].map((key) => (
        <div
          key={key}
          className="space-y-5 rounded-xl border border-border bg-card p-5 motion-safe:animate-pulse"
          aria-hidden="true"
        >
          <div className="h-9 w-2/3 rounded-md bg-muted" />
          <div className="h-8 w-1/2 rounded-md bg-muted" />
          <div className="h-24 rounded-md bg-muted" />
          <div className="h-8 rounded-md bg-muted" />
        </div>
      ))}
    </div>
  );
}
