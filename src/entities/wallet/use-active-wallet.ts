"use client";

import { useConnection } from "wagmi";

import { useWatchWallets } from "@/entities/wallet/watch-wallet-provider";
import { useWalletSession } from "@/shared/lib/web3/wallet-session";

export function useActiveWallet() {
  const { address, status } = useConnection();
  const session = useWalletSession();
  const { wallets, activeAddress, hasHydrated } = useWatchWallets();
  const watched = wallets.find((wallet) => wallet.address === activeAddress);
  const loading =
    !hasHydrated ||
    (!watched && (session === "restoring" || status === "reconnecting"));
  return {
    address: loading
      ? undefined
      : (watched?.address ?? (status === "connected" ? address : undefined)),
    name: watched?.name,
    loading,
  };
}
