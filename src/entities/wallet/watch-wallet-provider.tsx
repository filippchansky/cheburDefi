"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";

import { createWatchWalletStore } from "@/entities/wallet/watch-wallet-store";

const WatchWalletContext = createContext<ReturnType<
  typeof createWatchWalletStore
> | null>(null);

export function WatchWalletProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createWatchWalletStore);
  useEffect(() => store.getState().hydrate(), [store]);
  return (
    <WatchWalletContext.Provider value={store}>
      {children}
    </WatchWalletContext.Provider>
  );
}

export function useWatchWallets() {
  const store = useContext(WatchWalletContext);
  if (!store) throw new Error("WatchWalletProvider is required.");
  return useStore(store);
}
