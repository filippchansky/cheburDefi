// Fixed public market identifiers. No wallet address is sent to the price provider.
export const priceIds = {
  eth: "coingecko:ethereum",
  ethereumWeth: "ethereum:0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",
  arbitrumWeth: "arbitrum:0x82af49447d8a07e3bd95bd0d56f35241523fbab1",
  ethereumWbtc: "ethereum:0x2260fac5e5542a773aa44fbcfedf7c193bc2c599",
  arbitrumWbtc: "arbitrum:0x2f2a2543b76a4166549f7aab2e75bef0aefc5b0f",
  ethereumUsdc: "ethereum:0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
  arbitrumUsdc: "arbitrum:0xaf88d065e77c8cc2239327c5edb3a432268e5831",
  arbitrumUsdcE: "arbitrum:0xff970a61a04b1ca14834a43f5de4533ebddb5cc8",
} as const;

export const priceMaxAgeMs = 15 * 60_000;
export const balanceMaxAgeMs = 15 * 60_000;
