import { http } from "viem";
import { arbitrum, mainnet } from "viem/chains";

import { env } from "@/shared/config/env";

export const supportedChains = [arbitrum, mainnet] as const;
export type SupportedChainId = (typeof supportedChains)[number]["id"];
export const defaultChain = supportedChains[0];

// Used by both Viem and Wagmi. Add a transport here for each new chain.
export function createTransports() {
  return {
    [arbitrum.id]: http(env.NEXT_PUBLIC_ARBITRUM_RPC_URL),
    [mainnet.id]: http(env.NEXT_PUBLIC_ETHEREUM_RPC_URL),
  };
}
