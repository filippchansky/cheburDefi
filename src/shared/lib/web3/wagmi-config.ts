import { createConfig, createStorage, noopStorage } from "wagmi";

import { createTransports, supportedChains } from "@/shared/config/chains";

export function createWagmiConfig() {
  return createConfig({
    chains: supportedChains,
    transports: createTransports(),
    ssr: true,
    connectors: [],
    multiInjectedProviderDiscovery: false,
    // SSR hydration requires the persistence interface even when nothing is saved.
    storage: createStorage({ storage: noopStorage }),
  });
}
