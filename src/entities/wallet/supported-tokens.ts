import type { SupportedChainId } from "@/shared/config/chains";
import { chainTokens, type TokenMetadata } from "@/shared/config/tokens";

// Curated deployments, not automatic token discovery. Metadata checked Dec 7, 2026.
// https://developers.circle.com/stablecoins/usdc-contract-addresses
// https://developer.arbitrum.io/arbitrum-bridge/usdc-arbitrum-one
export const supportedTokens: Record<
  SupportedChainId,
  readonly TokenMetadata[]
> = {
  42161: [chainTokens[42161].usdc, chainTokens[42161].usdcE],
  1: [chainTokens[1].usdc],
};
