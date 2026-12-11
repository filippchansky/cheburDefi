import { describe, expect, it } from "vitest";
import { zeroAddress } from "viem";

import { supportedPair } from "@/protocols/uniswap/config";
import { chainTokens } from "@/shared/config/tokens";

describe("Uniswap supported pairs", () => {
  it.each([1, 42161] as const)(
    "accepts only curated base/stable pairs on chain %s in either order",
    (chainId) => {
      const { weth, wbtc, usdc } = chainTokens[chainId];
      for (const base of [weth, wbtc]) {
        expect(supportedPair(chainId, base.address, usdc.address)).toEqual([
          base,
          usdc,
        ]);
        expect(supportedPair(chainId, usdc.address, base.address)).toEqual([
          usdc,
          base,
        ]);
      }
      expect(
        supportedPair(chainId, weth.address, wbtc.address),
      ).toBeUndefined();
      expect(
        supportedPair(chainId, wbtc.address, wbtc.address),
      ).toBeUndefined();
      expect(supportedPair(chainId, wbtc.address, zeroAddress)).toBeUndefined();
      const otherChain = chainId === 1 ? 42161 : 1;
      expect(
        supportedPair(
          chainId,
          chainTokens[otherChain].wbtc.address,
          usdc.address,
        ),
      ).toBeUndefined();
    },
  );

  it("supports WBTC/USDC.e only on Arbitrum and rejects stablecoin-only pools", () => {
    const { wbtc, usdc, usdcE } = chainTokens[42161];
    expect(supportedPair(42161, wbtc.address, usdcE.address)).toEqual([
      wbtc,
      usdcE,
    ]);
    expect(supportedPair(42161, usdc.address, usdcE.address)).toBeUndefined();
    expect(
      supportedPair(1, chainTokens[1].wbtc.address, usdcE.address),
    ).toBeUndefined();
  });
});
