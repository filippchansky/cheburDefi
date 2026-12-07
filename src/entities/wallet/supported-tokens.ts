import type { Address } from "viem";

import type { SupportedChainId } from "@/shared/config/chains";
import { priceIds } from "@/shared/config/asset-prices";

export type SupportedToken = {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  priceId: string;
};

// Curated deployments, not automatic token discovery. Metadata checked Dec 7, 2026.
// https://developers.circle.com/stablecoins/usdc-contract-addresses
// https://developer.arbitrum.io/arbitrum-bridge/usdc-arbitrum-one
export const supportedTokens: Record<
  SupportedChainId,
  readonly SupportedToken[]
> = {
  42161: [
    {
      address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      priceId: priceIds.arbitrumUsdc,
    },
    {
      address: "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8",
      symbol: "USDC.e",
      name: "Bridged USD Coin",
      decimals: 6,
      priceId: priceIds.arbitrumUsdcE,
    },
  ],
  1: [
    {
      address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      priceId: priceIds.ethereumUsdc,
    },
  ],
};
