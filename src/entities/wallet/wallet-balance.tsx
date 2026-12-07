"use client";

import { ExternalLink, LoaderCircle, RefreshCw, Wallet } from "lucide-react";
import Link from "next/link";
import { formatUnits, type Address } from "viem";
import { useBalance, useConnection } from "wagmi";

import { CopyAddressButton } from "@/entities/wallet/copy-address-button";
import { useWatchWallets } from "@/entities/wallet/watch-wallet-provider";
import { defaultChain } from "@/shared/config/chains";
import { useWalletSession } from "@/shared/lib/web3/wallet-session";
import { Button } from "@/shared/ui/button";

export function WalletBalance() {
  const { address, status } = useConnection();
  const session = useWalletSession();
  const { wallets, activeAddress, hasHydrated } = useWatchWallets();
  const watched = wallets.find((wallet) => wallet.address === activeAddress);

  if (!hasHydrated) {
    return (
      <p role="status" className="py-16 text-sm text-muted-foreground">
        Loading saved wallets…
      </p>
    );
  }

  if (watched) {
    return (
      <WalletBalanceCard
        key={watched.address}
        address={watched.address}
        name={watched.name}
      />
    );
  }

  if (session === "restoring" || status === "reconnecting") {
    return (
      <section
        role="status"
        className="flex min-h-80 flex-1 items-center justify-center gap-2 py-16 text-sm text-muted-foreground"
      >
        <LoaderCircle
          className="size-4 shrink-0 motion-safe:animate-spin"
          aria-hidden="true"
        />
        Restoring wallet connection…
      </section>
    );
  }

  if (status !== "connected" || !address) {
    return (
      <section
        className="flex min-h-80 flex-1 flex-col items-center justify-center py-16 text-center"
        aria-labelledby="wallet-empty-heading"
      >
        <div className="mb-5 flex size-12 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
          <Wallet className="size-5" aria-hidden="true" />
        </div>
        <h2 id="wallet-empty-heading" className="font-medium">
          Connect your wallet
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
          {session === "unavailable"
            ? "Your previous wallet could not be restored. Enable or unlock your extension, then connect again."
            : `Use Connect wallet in the header to view your ETH balance on ${defaultChain.name}.`}
        </p>
        <Button asChild variant="ghost" className="mt-4">
          <Link href="/wallets">Add an address to watch</Link>
        </Button>
      </section>
    );
  }

  // A new address gets a fresh view; previous account data is never a placeholder.
  return <WalletBalanceCard key={address} address={address} />;
}

function WalletBalanceCard({
  address,
  name,
}: {
  address: Address;
  name?: string;
}) {
  const balance = useBalance({
    address,
    // Read Arbitrum regardless of the network selected in the extension.
    chainId: defaultChain.id,
    query: { retry: false, refetchOnWindowFocus: false },
  });
  const hasData = balance.data != null;

  return (
    <section
      className="mt-8 w-full max-w-2xl rounded-lg border border-border bg-card p-5 text-card-foreground sm:p-6"
      aria-labelledby="wallet-balance-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="wallet-balance-heading"
          className="min-w-0 break-all text-sm font-medium"
        >
          {name ?? "Connected wallet"}
        </h2>
        <span className="text-xs text-muted-foreground">
          {defaultChain.name} · {name ? "Watch-only" : "Read-only"}
        </span>
      </div>
      <p className="mt-4 select-all break-all font-mono text-sm leading-6 text-muted-foreground">
        {address}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <CopyAddressButton address={address} />
        <Button asChild variant="ghost">
          <a
            href={`${defaultChain.blockExplorers.default.url}/address/${address}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink aria-hidden="true" />
            View on explorer
          </a>
        </Button>
      </div>
      <div
        className="mt-6 border-t border-border pt-6"
        aria-live="polite"
        aria-busy={balance.isFetching}
      >
        <p className="text-sm text-muted-foreground">ETH balance</p>
        {hasData ? (
          <p className="mt-3 break-all font-mono text-3xl font-medium tracking-tight tabular-nums">
            {formatUnits(balance.data.value, balance.data.decimals)}{" "}
            <span className="text-base text-muted-foreground">
              {balance.data.symbol}
            </span>
          </p>
        ) : balance.isPending ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle
              className="size-4 motion-safe:animate-spin"
              aria-hidden="true"
            />
            Loading balance…
          </p>
        ) : (
          <p
            className="mt-3 text-3xl text-muted-foreground"
            aria-label="Balance unavailable"
          >
            —
          </p>
        )}
        {balance.dataUpdatedAt > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Updated{" "}
            {new Date(balance.dataUpdatedAt).toLocaleTimeString("en-GB")}
          </p>
        )}
      </div>
      {balance.isError && (
        <p role="alert" className="mt-4 text-sm leading-6 text-destructive">
          {hasData
            ? "Could not refresh. The displayed balance may be out of date."
            : "Could not load balance. Check your connection and try again."}
        </p>
      )}
      <Button
        type="button"
        variant="ghost"
        className="mt-4"
        disabled={balance.isFetching}
        onClick={() => void balance.refetch()}
      >
        <RefreshCw
          className={
            balance.isFetching ? "motion-safe:animate-spin" : undefined
          }
          aria-hidden="true"
        />
        {balance.isFetching
          ? "Refreshing…"
          : balance.isError
            ? "Try again"
            : "Refresh balance"}
      </Button>
    </section>
  );
}
