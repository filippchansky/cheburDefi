"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Address } from "viem";
import { useConfig } from "wagmi";
import { getPublicClient } from "wagmi/actions";

import { buildLiquidityPortfolio } from "@/features/uniswap-positions/build-liquidity-portfolio";
import { readUniswapPositions } from "@/protocols/uniswap/read-positions";
import { fetchAssetPrices } from "@/shared/api/asset-prices";
import { supportedChains } from "@/shared/config/chains";

export function useUniswapPositions(address: Address) {
  const config = useConfig();
  const networks = useQueries({
    queries: supportedChains.map((chain) => ({
      queryKey: ["uniswap-v3", chain.id, address.toLowerCase()],
      queryFn: ({ signal }: { signal: AbortSignal }) => {
        const client = getPublicClient(config, { chainId: chain.id });
        if (!client) throw new Error("Network unavailable.");
        return readUniswapPositions(client, chain.id, address, signal);
      },
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 60_000,
    })),
  });
  const prices = useQuery({
    queryKey: ["asset-prices", "usd"],
    queryFn: ({ signal }) => fetchAssetPrices(signal),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const portfolio = buildLiquidityPortfolio(
    address,
    networks.map((network, index) => ({
      chainId: supportedChains[index].id,
      snapshot: network.data,
      isError: network.isError,
    })),
    prices.data,
    now,
    prices.isError,
  );
  return { networks, prices, now, portfolio };
}
