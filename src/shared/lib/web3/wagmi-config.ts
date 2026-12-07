import { createConfig } from "wagmi";

import { createTransports, supportedChains } from "@/shared/config/chains";
import { createWalletStorage } from "@/shared/lib/web3/wallet-storage";

export function createWagmiConfig() {
  const { storage, isRememberedConnector } = createWalletStorage();
  const config = createConfig({
    chains: supportedChains,
    transports: createTransports(),
    // Independent eth_getBalance / eth_call reads; no Multicall deployment required.
    batch: { multicall: false },
    ssr: true,
    connectors: [],
    // Wagmi creates injected connectors for wallets announced through EIP-6963.
    multiInjectedProviderDiscovery: true,
    storage,
  });

  // Some extensions emit accountsChanged even after Disconnect. Accept a
  // connection only when this app still remembers the user's wallet choice.
  config.subscribe(
    (state) =>
      state.status === "connected"
        ? state.connections.get(state.current ?? "")?.connector.id
        : undefined,
    (id) => {
      if (id && !isRememberedConnector(id)) {
        config.setState((state) => {
          const connections = new Map(
            [...state.connections].filter(([, connection]) =>
              isRememberedConnector(connection.connector.id),
            ),
          );
          const current = connections.keys().next().value ?? null;
          return {
            ...state,
            connections,
            current,
            status: current ? "connected" : "disconnected",
          };
        });
      }
    },
  );
  return config;
}
