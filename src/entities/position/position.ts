import type { Address } from "viem";

import type { SupportedChainId } from "@/shared/config/chains";
import type { TokenMetadata } from "@/shared/config/tokens";

export type PositionAsset = TokenMetadata & {
  inLiquidity: bigint;
  // Includes previously withdrawn principal that has not yet been collected.
  collectable: bigint;
  // Known only when the stored debt cannot include withdrawn principal.
  // Absent means unknown, including snapshots from older query cache entries.
  collectableFees?: bigint;
};

export type LiquidityPosition = {
  id: string;
  chainId: SupportedChainId;
  manager: Address;
  tokenId: bigint;
  pool: Address;
  fee: number;
  liquidity: bigint;
  tickLower: number;
  tickUpper: number;
  inRange: boolean;
  // Stablecoin per base token (WETH/WBTC), fixed to 18 decimals; not a USD quote.
  priceLower: bigint;
  priceUpper: bigint;
  currentPrice: bigint;
  assets: readonly [PositionAsset, PositionAsset];
};

export type PositionSnapshot = {
  chainId: SupportedChainId;
  blockNumber: bigint;
  blockTimestamp: number;
  owner: Address;
  totalNfts: bigint;
  unsupportedCount: bigint;
  emptyCount: bigint;
  failedCount: bigint;
  positions: LiquidityPosition[];
};
