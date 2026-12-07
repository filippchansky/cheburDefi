"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";

import { WatchWalletProvider } from "@/entities/wallet/watch-wallet-provider";
import { createWagmiConfig } from "@/shared/lib/web3/wagmi-config";
import { WalletSessionProvider } from "@/shared/lib/web3/wallet-session";

export function AppProviders({ children }: { children: ReactNode }) {
  // Per provider tree on the server; stable for the lifetime of the browser tree.
  const [queryClient] = useState(
    () =>
      new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } }),
  );
  const [wagmiConfig] = useState(createWagmiConfig);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
    >
      <WagmiProvider config={wagmiConfig} reconnectOnMount={false}>
        <QueryClientProvider client={queryClient}>
          <WalletSessionProvider>
            <WatchWalletProvider>{children}</WatchWalletProvider>
          </WalletSessionProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </ThemeProvider>
  );
}
