import { describe, expect, it } from "vitest";
import { parseUnits } from "viem";

import type { LiquidityPosition } from "@/entities/position/position";
import { positionValuation } from "@/entities/position/valuation";
import { uniswapV3 } from "@/protocols/uniswap/config";
import { chainTokens } from "@/shared/config/tokens";
import { formatUsd } from "@/shared/lib/usd-valuation";
import { testPool } from "./uniswap-fixture";

const now = 1_800_000_000_000;
const weth = chainTokens[42161].weth;
const usdc = chainTokens[42161].usdcE;
const position: LiquidityPosition = {
  id: "42161:manager:1",
  chainId: 42161,
  manager: uniswapV3[42161].manager,
  tokenId: BigInt(1),
  pool: testPool,
  fee: 3000,
  liquidity: BigInt(1),
  tickLower: -60,
  tickUpper: 60,
  inRange: true,
  priceLower: BigInt(0),
  priceUpper: BigInt(0),
  currentPrice: BigInt(0),
  assets: [
    {
      ...weth,
      inLiquidity: parseUnits("1", 18),
      collectable: parseUnits("0.01", 18),
    },
    {
      ...usdc,
      inLiquidity: parseUnits("100", 6),
      collectable: parseUnits("2", 6),
    },
  ],
};
const prices = {
  source: "DefiLlama" as const,
  quotes: {
    [weth.priceId]: { usd: "2000.00000000", updatedAt: now },
    [usdc.priceId]: { usd: "0.95000000", updatedAt: now },
  },
};

describe("Uniswap position valuation", () => {
  it.each([1, 42161] as const)(
    "values 8-decimal WBTC with its own quote on chain %s",
    (chainId) => {
      const wbtc = chainTokens[chainId].wbtc;
      const stable = chainTokens[chainId].usdc;
      const btcPosition: LiquidityPosition = {
        ...position,
        chainId,
        assets: [
          {
            ...wbtc,
            inLiquidity: parseUnits("0.001", 8),
            collectable: parseUnits("0.00001", 8),
          },
          {
            ...stable,
            inLiquidity: parseUnits("50", 6),
            collectable: parseUnits("2", 6),
          },
        ],
      };
      const quotes = {
        source: "DefiLlama" as const,
        quotes: {
          [wbtc.priceId]: { usd: "60000.00000000", updatedAt: now },
          [stable.priceId]: { usd: "0.95000000", updatedAt: now },
        },
      };
      const value = positionValuation(btcPosition, quotes, now, now, false);
      expect(value.inLiquidity.usd).toBe(parseUnits("107.5", 18));
      expect(value.collectable.usd).toBe(parseUnits("2.5", 18));
      expect(value.total.usd).toBe(parseUnits("110", 18));
      expect(value.partial).toBe(false);
      delete quotes.quotes[wbtc.priceId];
      const missing = positionValuation(btcPosition, quotes, now, now, false);
      expect(missing.partial).toBe(true);
      expect(missing.total.usd).toBe(parseUnits("49.4", 18));
    },
  );
  it("includes liquidity and collectable funds exactly once and values USDC.e independently", () => {
    const value = positionValuation(position, prices, now, now, false);
    expect(value.inLiquidity.usd).toBe(parseUnits("2095", 18));
    expect(value.collectable.usd).toBe(parseUnits("21.90", 18));
    expect(value.total.usd).toBe(parseUnits("2116.90", 18));
    expect(value.partial).toBe(false);
  });
  it("shows a partial subtotal when a quote is missing or in the future", () => {
    const missing = {
      ...prices,
      quotes: { [weth.priceId]: prices.quotes[weth.priceId] },
    };
    expect(positionValuation(position, missing, now, now, false)).toMatchObject(
      { partial: true, total: { usd: parseUnits("2020", 18), valuedCount: 1 } },
    );
    const future = {
      ...prices,
      quotes: {
        ...prices.quotes,
        [usdc.priceId]: {
          ...prices.quotes[usdc.priceId],
          updatedAt: now + 120_000,
        },
      },
    };
    expect(positionValuation(position, future, now, now, false).partial).toBe(
      true,
    );
  });
  it("keeps timestamps when marking stale prices, snapshots and failed refreshes", () => {
    expect(
      positionValuation(position, prices, now, now + 16 * 60_000, false).total
        .stale,
    ).toBe(true);
    expect(
      positionValuation(position, prices, now - 16 * 60_000, now, false).total
        .stale,
    ).toBe(true);
    expect(
      positionValuation(position, prices, now, now, true).total.stale,
    ).toBe(true);
    expect(prices.quotes[weth.priceId].updatedAt).toBe(now);
  });
  it("values confirmed zero quantities without quotes and sums before cent rounding", () => {
    const dust: LiquidityPosition = {
      ...position,
      assets: [
        {
          ...position.assets[0],
          inLiquidity: BigInt(0),
          collectable: BigInt(0),
        },
        {
          ...position.assets[1],
          inLiquidity: parseUnits("0.005", 6),
          collectable: parseUnits("0.005", 6),
        },
      ],
    };
    const value = positionValuation(
      dust,
      {
        source: "DefiLlama",
        quotes: { [usdc.priceId]: { usd: "1.00000000", updatedAt: now } },
      },
      now,
      now,
      false,
    );
    expect(value.partial).toBe(false);
    expect(formatUsd(value.total.usd)).toBe("$0.01");
  });
});
