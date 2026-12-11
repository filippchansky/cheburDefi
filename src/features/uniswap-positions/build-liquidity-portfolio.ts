import type { Address } from "viem";

import type {
  LiquidityPortfolio,
  LiquidityPositionAnalytics,
  LiquidityUsdSubtotal,
} from "@/entities/position/liquidity";
import { available, unavailable } from "@/entities/position/metric";
import { positionPerformance } from "@/entities/position/performance";
import type { PositionSnapshot } from "@/entities/position/position";
import { positionRange } from "@/entities/position/range";
import { positionValuation } from "@/entities/position/valuation";
import type { PriceSnapshot } from "@/shared/api/asset-prices";
import { balanceMaxAgeMs } from "@/shared/config/asset-prices";
import { supportedChains, type SupportedChainId } from "@/shared/config/chains";

export type LiquidityNetworkInput = {
  chainId: SupportedChainId;
  snapshot?: PositionSnapshot;
  isError: boolean;
};

// Pure projection of the existing real RPC and price queries. No second cache,
// mock fallback, history inference or additional network request is introduced.
export function buildLiquidityPortfolio(
  owner: Address,
  inputs: readonly LiquidityNetworkInput[],
  prices: PriceSnapshot | undefined,
  now: number,
  pricesFailed: boolean,
): LiquidityPortfolio {
  const positions: LiquidityPositionAnalytics[] = [];
  const networks = supportedChains.map(
    (chain): LiquidityPortfolio["networks"][number] => {
      const matches = inputs.filter((input) => input.chainId === chain.id);
      const input = matches.length === 1 ? matches[0] : undefined;
      const snapshot = input?.snapshot;
      if (!snapshot)
        return {
          chainId: chain.id,
          status: input?.isError || matches.length > 1 ? "error" : "pending",
          stale: !!input?.isError,
        };
      // Cache/source mistakes must never publish another owner's or chain's assets.
      if (
        snapshot.chainId !== chain.id ||
        snapshot.owner.toLowerCase() !== owner.toLowerCase() ||
        snapshot.positions.some((position) => position.chainId !== chain.id)
      )
        return { chainId: chain.id, status: "error", stale: true };
      const stale =
        input.isError ||
        now - snapshot.blockTimestamp > balanceMaxAgeMs ||
        snapshot.blockTimestamp > now + 60_000;
      for (const position of snapshot.positions) {
        const current = positionValuation(
          position,
          prices,
          snapshot.blockTimestamp,
          now,
          stale || pricesFailed,
        );
        positions.push({
          id: position.id,
          reference: {
            label: `NFT #${position.tokenId}`,
            url: `${chain.blockExplorers.default.url}/token/${position.manager}?a=${position.tokenId}`,
          },
          pool: {
            id: `${chain.id}:uniswap-v3:${position.pool.toLowerCase()}`,
            protocol: "uniswap-v3",
            chainId: chain.id,
            address: position.pool,
            tokens: [position.assets[0], position.assets[1]],
            feeMillionths: position.fee,
          },
          source: {
            kind: "rpc",
            owner: snapshot.owner,
            blockNumber: snapshot.blockNumber,
            timestamp: snapshot.blockTimestamp,
          },
          status:
            position.liquidity === BigInt(0)
              ? "no-liquidity"
              : position.inRange
                ? "in-range"
                : "out-of-range",
          assets: position.assets,
          price: {
            lower: position.priceLower,
            upper: position.priceUpper,
            current: position.currentPrice,
          },
          range: positionRange(
            position.priceLower,
            position.priceUpper,
            position.currentPrice,
          ),
          current,
          openedAt: unavailable("unknown-open-date"),
          ageMs: unavailable("unknown-open-date"),
          unclaimedFeesUsd: position.assets.some(
            (asset) => asset.collectableFees === undefined,
          )
            ? unavailable("mixed-principal-and-fees")
            : current.unclaimedFees.valuedCount <
                current.unclaimedFees.totalCount
              ? unavailable("missing-price")
              : available(current.unclaimedFees.usd),
          performance: positionPerformance(),
        });
      }
      return {
        chainId: chain.id,
        status: "ready",
        blockNumber: snapshot.blockNumber,
        timestamp: snapshot.blockTimestamp,
        failedCount: snapshot.failedCount,
        unsupportedCount: snapshot.unsupportedCount,
        emptyCount: snapshot.emptyCount,
        stale,
      };
    },
  );
  const subtotal = (
    field: "inLiquidity" | "collectable" | "unclaimedFees" | "total",
  ): LiquidityUsdSubtotal =>
    positions.reduce<LiquidityUsdSubtotal>(
      (sum, position) => {
        const value = position.current[field];
        return {
          usd: sum.usd + value.usd,
          valuedCount: sum.valuedCount + value.valuedCount,
          totalCount: sum.totalCount + value.totalCount,
          stale: sum.stale || value.stale,
        };
      },
      { usd: BigInt(0), valuedCount: 0, totalCount: 0, stale: false },
    );
  const summary = {
    liquidity: subtotal("inLiquidity"),
    collectable: subtotal("collectable"),
    unclaimedFees: subtotal("unclaimedFees"),
    total: subtotal("total"),
    activePositions: positions.filter(
      (position) => position.status !== "no-liquidity",
    ).length,
    outOfRangePositions: positions.filter(
      (position) => position.status === "out-of-range",
    ).length,
    noLiquidityPositions: positions.filter(
      (position) => position.status === "no-liquidity",
    ).length,
  };
  const partial =
    networks.some(
      (network) =>
        network.status !== "ready" ||
        (network.failedCount ?? BigInt(0)) > BigInt(0),
    ) || positions.some((position) => position.current.partial);
  return {
    owner,
    positions,
    networks,
    summary,
    partial,
    hasValue: summary.total.valuedCount > 0 || !partial,
    stale: networks.some((network) => network.stale) || summary.total.stale,
  };
}
