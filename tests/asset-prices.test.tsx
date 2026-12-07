import { afterEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/prices/route";
import { parseProviderPrices } from "@/shared/api/asset-prices";
import { priceIds } from "@/shared/config/asset-prices";
import { supportedTokens } from "@/entities/wallet/supported-tokens";

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

const upstreamQuote = {
  price: 0.987654321,
  timestamp: 1_800_000_000,
  confidence: 0.99,
};
afterEach(() => vi.unstubAllGlobals());

describe("public price feed", () => {
  it("keeps quote timestamps, quantizes prices to 8 decimals and never substitutes USDC for USDC.e", () => {
    const snapshot = parseProviderPrices({
      coins: {
        [priceIds.arbitrumUsdc]: upstreamQuote,
        [priceIds.arbitrumUsdcE]: { ...upstreamQuote, price: 0.95 },
        unrelated: upstreamQuote,
      },
    });
    expect(snapshot.quotes).toEqual({
      [priceIds.arbitrumUsdc]: {
        usd: "0.98765432",
        updatedAt: 1_800_000_000_000,
      },
      [priceIds.arbitrumUsdcE]: {
        usd: "0.95000000",
        updatedAt: 1_800_000_000_000,
      },
    });
    expect(snapshot.quotes[priceIds.ethereumUsdc]).toBeUndefined();
  });

  it("rejects individual invalid quotes while keeping valid ones", () => {
    for (const invalid of [
      { ...upstreamQuote, price: 0 },
      { ...upstreamQuote, price: -1 },
      { ...upstreamQuote, price: Infinity },
      { ...upstreamQuote, price: null },
      { ...upstreamQuote, price: "1" },
      { ...upstreamQuote, price: 0.00000000001 },
      { ...upstreamQuote, timestamp: undefined },
      { ...upstreamQuote, confidence: 0.5 },
    ]) {
      const { quotes } = parseProviderPrices({
        coins: {
          [priceIds.eth]: upstreamQuote,
          [priceIds.arbitrumUsdc]: invalid,
        },
      });
      expect(quotes[priceIds.eth]).toBeDefined();
      expect(quotes[priceIds.arbitrumUsdc]).toBeUndefined();
    }
    expect(() => parseProviderPrices({ error: "Wrong shape" })).toThrow();
  });

  it("matches each supported token to its own network and contract identifier", () => {
    for (const [chainId, tokens] of Object.entries(supportedTokens)) {
      for (const token of tokens) {
        expect(token.priceId).toBe(
          `${chainId === "1" ? "ethereum" : "arbitrum"}:${token.address.toLowerCase()}`,
        );
      }
    }
  });

  it("serves a sanitized snapshot through a fixed allowlist endpoint without wallet data", async () => {
    const upstream = vi.fn<typeof fetch>(async () =>
      Response.json({
        coins: { [priceIds.eth]: { ...upstreamQuote, price: 2000 } },
      }),
    );
    vi.stubGlobal("fetch", upstream);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      source: "DefiLlama",
      quotes: {
        [priceIds.eth]: { usd: "2000.00000000", updatedAt: 1_800_000_000_000 },
      },
    });
    expect(upstream.mock.calls[0]?.[0]).toBe(
      `https://coins.llama.fi/prices/current/${Object.values(priceIds).join(",")}`,
    );
  });

  it.each(["network", "rate limit", "malformed"])(
    "maps %s failures to a generic 502 response",
    async (failure) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          if (failure === "network")
            throw new Error("Private upstream diagnostic");
          if (failure === "rate limit")
            return Response.json(
              { error: "Private upstream diagnostic" },
              { status: 429 },
            );
          return Response.json({ invalid: true });
        }),
      );
      const response = await GET();
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({
        error: "Prices are temporarily unavailable.",
      });
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    },
  );
});
