import type { Address } from "viem";

import { priceIds } from "@/shared/config/asset-prices";
import type { SupportedChainId } from "@/shared/config/chains";

export type TokenMetadata = {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  priceId: string;
};

// Curated contracts; checked Dec 7, 2026. Never identify tokens by their symbol.
// https://developers.circle.com/stablecoins/usdc-contract-addresses
// https://developer.arbitrum.io/arbitrum-bridge/usdc-arbitrum-one
// https://github.com/Uniswap/sdks/blob/main/sdks/sdk-core/src/entities/weth9.ts
// WBTC addresses and 8 decimals checked Dec 9, 2026:
// https://etherscan.io/token/0x2260fac5e5542a773aa44fbcfedf7c193bc2c599
// https://arbiscan.io/token/0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f
export const chainTokens = {
  1: {
    wbtc: {
      address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599",
      symbol: "WBTC",
      name: "Wrapped BTC",
      decimals: 8,
      priceId: priceIds.ethereumWbtc,
    },
    weth: {
      address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
      symbol: "WETH",
      name: "Wrapped Ether",
      decimals: 18,
      priceId: priceIds.ethereumWeth,
    },
    usdc: {
      address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      priceId: priceIds.ethereumUsdc,
    },
  },
  42161: {
    wbtc: {
      address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f",
      symbol: "WBTC",
      name: "Wrapped BTC",
      decimals: 8,
      priceId: priceIds.arbitrumWbtc,
    },
    weth: {
      address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1",
      symbol: "WETH",
      name: "Wrapped Ether",
      decimals: 18,
      priceId: priceIds.arbitrumWeth,
    },
    usdc: {
      address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      priceId: priceIds.arbitrumUsdc,
    },
    usdcE: {
      address: "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8",
      symbol: "USDC.e",
      name: "Bridged USD Coin",
      decimals: 6,
      priceId: priceIds.arbitrumUsdcE,
    },
  },
} as const satisfies Record<SupportedChainId, Record<string, TokenMetadata>>;
