import type { Address } from "viem";

import type { SupportedChainId } from "@/shared/config/chains";
import { chainTokens, type TokenMetadata } from "@/shared/config/tokens";

// Official v3 deployments, checked Dec 7, 2026; explicitly keyed by chain.
// https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments
// https://developers.uniswap.org/docs/protocols/v3/deployments/v3-arbitrum-deployments
export const uniswapV3 = {
  1: {
    manager: "0xC36442b4a4522E871399CD717aBDD847Ab11FE88",
    factory: "0x1F98431c8aD98523631AE4a59f267346ea31F984",
  },
  42161: {
    manager: "0xC36442b4a4522E871399CD717aBDD847Ab11FE88",
    factory: "0x1F98431c8aD98523631AE4a59f267346ea31F984",
  },
} as const satisfies Record<
  SupportedChainId,
  { manager: Address; factory: Address }
>;

export function supportedPair(
  chainId: SupportedChainId,
  token0: Address,
  token1: Address,
): readonly [TokenMetadata, TokenMetadata] | undefined {
  const tokens: readonly TokenMetadata[] = Object.values(chainTokens[chainId]);
  const first = tokens.find(
    (token) => token.address.toLowerCase() === token0.toLowerCase(),
  );
  const second = tokens.find(
    (token) => token.address.toLowerCase() === token1.toLowerCase(),
  );
  if (!first || !second || first.address === second.address) return;
  const { weth, wbtc } = chainTokens[chainId];
  const isBase = (token: TokenMetadata) =>
    token.address === weth.address || token.address === wbtc.address;
  // Only WETH or WBTC against a curated stablecoin, never WETH/WBTC or USDC/USDC.e.
  if (isBase(first) === isBase(second)) return;
  return [first, second];
}
