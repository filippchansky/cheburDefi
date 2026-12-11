import type { LiquidityPosition } from "@/entities/position/position";
import type { PriceSnapshot } from "@/shared/api/asset-prices";
import { sumValuation } from "@/shared/lib/usd-valuation";

export function positionValuation(
  position: LiquidityPosition,
  prices: PriceSnapshot | undefined,
  timestamp: number,
  now: number,
  failedRefresh: boolean,
) {
  const assets = position.assets.map((asset) => ({
    decimals: asset.decimals,
    updatedAt: timestamp,
    isError: failedRefresh,
    quote: prices?.quotes[asset.priceId],
  }));
  const inLiquidity = sumValuation(
    assets.map((asset, i) => ({
      ...asset,
      value: position.assets[i].inLiquidity,
    })),
    now,
  );
  const collectable = sumValuation(
    assets.map((asset, i) => ({
      ...asset,
      value: position.assets[i].collectable,
    })),
    now,
  );
  const total = sumValuation(
    assets.map((asset, i) => ({
      ...asset,
      value: position.assets[i].inLiquidity + position.assets[i].collectable,
    })),
    now,
  );
  const unclaimedFees = sumValuation(
    assets.map((asset, i) => ({
      ...asset,
      value: position.assets[i].collectableFees,
    })),
    now,
  );
  return {
    inLiquidity,
    collectable,
    total,
    unclaimedFees,
    partial: total.valuedCount < total.totalCount,
  };
}
