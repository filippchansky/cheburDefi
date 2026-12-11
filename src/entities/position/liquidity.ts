import type { Address } from "viem";

import type { Metric } from "@/entities/position/metric";
import type { PositionPerformance } from "@/entities/position/performance";
import type { PositionAsset } from "@/entities/position/position";
import type { positionRange } from "@/entities/position/range";
import type { positionValuation } from "@/entities/position/valuation";
import type { SupportedChainId } from "@/shared/config/chains";
import type { TokenMetadata } from "@/shared/config/tokens";

// Only implemented protocols are admitted. Other AMMs can add a protocol and a
// mapping later; the view model does not expose NFT IDs, ticks or manager ABI.
export type LiquidityPool = {
  id: string;
  protocol: "uniswap-v3";
  chainId: SupportedChainId;
  address: Address;
  tokens: readonly [TokenMetadata, TokenMetadata];
  feeMillionths: number;
};

export type LiquidityPositionAnalytics = {
  id: string;
  pool: LiquidityPool;
  reference: { label: string; url: string };
  source: {
    kind: "rpc";
    owner: Address;
    blockNumber: bigint;
    timestamp: number;
  };
  // Zero liquidity is not proof of closure. A collectable-only NFT remains visible.
  status: "in-range" | "out-of-range" | "no-liquidity";
  assets: readonly [PositionAsset, PositionAsset];
  price: { lower: bigint; upper: bigint; current: bigint };
  range: ReturnType<typeof positionRange>;
  current: ReturnType<typeof positionValuation>;
  openedAt: Metric<number>;
  ageMs: Metric<number>;
  unclaimedFeesUsd: Metric<bigint>;
  performance: PositionPerformance;
};

export type LiquidityUsdSubtotal = {
  // Known subtotal, even when incomplete; never present it as a complete value.
  usd: bigint;
  valuedCount: number;
  totalCount: number;
  stale: boolean;
};

export type LiquidityNetworkState = {
  chainId: SupportedChainId;
  status: "pending" | "error" | "ready";
  blockNumber?: bigint;
  timestamp?: number;
  failedCount?: bigint;
  unsupportedCount?: bigint;
  emptyCount?: bigint;
  stale: boolean;
};

export type LiquidityPortfolio = {
  owner: Address;
  positions: LiquidityPositionAnalytics[];
  networks: LiquidityNetworkState[];
  summary: {
    liquidity: LiquidityUsdSubtotal;
    collectable: LiquidityUsdSubtotal;
    unclaimedFees: LiquidityUsdSubtotal;
    total: LiquidityUsdSubtotal;
    activePositions: number;
    outOfRangePositions: number;
    noLiquidityPositions: number;
  };
  hasValue: boolean;
  partial: boolean;
  stale: boolean;
};
