// Fixed public market identifiers. No wallet address is sent to the price provider.
export const priceIds = {
  eth: "coingecko:ethereum",
  ethereumUsdc: "ethereum:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
  arbitrumUsdc: "arbitrum:0xaf88d065e77c8cc2239327c5edb3a432268e5831",
  arbitrumUsdcE: "arbitrum:0xff970a61a04b1ca14834a43f5de4533ebddb5cc8",
} as const;

export const priceMaxAgeMs = 15 * 60_000;
export const balanceMaxAgeMs = 15 * 60_000;
