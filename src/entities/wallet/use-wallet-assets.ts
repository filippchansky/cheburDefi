"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Address } from "viem";
import { useConfig } from "wagmi";
import { getBalanceQueryOptions, readContractQueryOptions } from "wagmi/query";

import { supportedTokens } from "@/entities/wallet/supported-tokens";
import { fetchAssetPrices } from "@/shared/api/asset-prices";
import { priceIds } from "@/shared/config/asset-prices";
import { supportedChains } from "@/shared/config/chains";
import { erc20BalanceAbi } from "@/shared/lib/web3/erc20-balance-abi";

const queryOptions = { retry: false, refetchOnWindowFocus: false } as const;
const tokens = supportedChains.flatMap((chain) =>
  supportedTokens[chain.id].map((token) => ({ ...token, chain })),
);

export function useWalletAssets(address: Address) {
  const config = useConfig();
  const nativeBalances = useQueries({
    queries: supportedChains.map((chain) =>
      getBalanceQueryOptions(config, {
        address,
        chainId: chain.id,
        query: queryOptions,
      }),
    ),
  });
  const tokenBalances = useQueries({
    queries: tokens.map((token) =>
      readContractQueryOptions(config, {
        address: token.address,
        abi: erc20BalanceAbi,
        functionName: "balanceOf",
        args: [address],
        chainId: token.chain.id,
        query: queryOptions,
      }),
    ),
  });
  const prices = useQuery({
    queryKey: ["asset-prices", "usd"],
    queryFn: ({ signal }) => fetchAssetPrices(signal),
    ...queryOptions,
    staleTime: 60_000,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // Update freshness labels while the page stays open, without polling RPCs.
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const assets = [
    ...nativeBalances.map((balance, index) => {
      const chain = supportedChains[index];
      return {
        ...balance,
        value: balance.data?.value,
        updatedAt: balance.dataUpdatedAt,
        chain,
        symbol: chain.nativeCurrency.symbol,
        name: "Native asset",
        decimals: chain.nativeCurrency.decimals,
        priceId: priceIds.eth,
        tokenAddress: undefined,
      };
    }),
    ...tokenBalances.map((balance, index) => {
      const token = tokens[index];
      return {
        ...balance,
        value: balance.data,
        updatedAt: balance.dataUpdatedAt,
        chain: token.chain,
        symbol: token.symbol,
        name: token.name,
        decimals: token.decimals,
        priceId: token.priceId,
        tokenAddress: token.address,
      };
    }),
  ].map((asset) => ({ ...asset, quote: prices.data?.quotes[asset.priceId] }));
  return { assets, prices, now };
}
