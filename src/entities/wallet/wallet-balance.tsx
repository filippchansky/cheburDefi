"use client";

import { ChevronRight, LoaderCircle, Wallet } from "lucide-react";
import Link from "next/link";
import type { Address } from "viem";
import { useConnection } from "wagmi";

import { CopyAddressButton } from "@/entities/wallet/copy-address-button";
import { useWatchWallets } from "@/entities/wallet/watch-wallet-provider";
import { WalletAssets } from "@/entities/wallet/wallet-assets";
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
            : "Use Connect wallet in the header to view your assets on Ethereum and Arbitrum One."}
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
  return (
    <div className="w-full max-w-3xl">
      <section
        className="flex min-w-0 items-center gap-3"
        aria-labelledby="wallet-balance-heading"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
          <Wallet className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="wallet-balance-heading"
            className="truncate text-sm font-medium"
            title={name ?? "Connected wallet"}
          >
            {name ?? "Connected wallet"}
          </h2>
          <p
            className="mt-1 max-w-xs truncate font-mono text-xs text-muted-foreground"
            title={address}
          >
            {address}
          </p>
        </div>
        <CopyAddressButton address={address} compact />
        <Button asChild variant="ghost" size="icon">
          <Link
            href="/wallets"
            aria-label="Manage wallets"
            title="Manage wallets"
          >
            <ChevronRight aria-hidden="true" />
          </Link>
        </Button>
      </section>
      <WalletAssets address={address} />
    </div>
  );
}
