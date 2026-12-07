import { z } from "zod";

import { priceIds } from "@/shared/config/asset-prices";

const quoteSchema = z.object({
  usd: z
    .string()
    .regex(/^\d{1,13}\.\d{8}$/)
    .refine((value) => /[1-9]/.test(value)),
  updatedAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export const priceSnapshotSchema = z.object({
  source: z.literal("DefiLlama"),
  quotes: z.record(z.string(), quoteSchema),
});
export type PriceSnapshot = z.infer<typeof priceSnapshotSchema>;
export type AssetQuote = z.infer<typeof quoteSchema>;

const providerPayloadSchema = z.object({
  coins: z.record(z.string(), z.unknown()),
});
const providerQuoteSchema = z.object({
  price: z.number().finite().positive().max(1_000_000_000_000),
  timestamp: z
    .number()
    .int()
    .positive()
    .max(Math.floor(Number.MAX_SAFE_INTEGER / 1000)),
  confidence: z.number().min(0.9).max(1),
});

export function parseProviderPrices(payload: unknown): PriceSnapshot {
  const { coins } = providerPayloadSchema.parse(payload);
  const quotes: PriceSnapshot["quotes"] = {};
  for (const id of Object.values(priceIds)) {
    const parsed = providerQuoteSchema.safeParse(coins[id]);
    if (!parsed.success) continue;
    // Quantize only the upstream quote; token amounts never pass through Number.
    const quote = quoteSchema.safeParse({
      usd: parsed.data.price.toFixed(8),
      updatedAt: parsed.data.timestamp * 1000,
    });
    if (quote.success) quotes[id] = quote.data;
  }
  return { source: "DefiLlama", quotes };
}

export async function fetchProviderPrices(): Promise<PriceSnapshot> {
  const response = await fetch(
    `https://coins.llama.fi/prices/current/${Object.values(priceIds).join(",")}`,
    {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
      headers: { Accept: "application/json" },
    },
  );
  if (!response.ok) throw new Error("Price provider unavailable.");
  return parseProviderPrices(await response.json());
}

export async function fetchAssetPrices(
  signal: AbortSignal,
): Promise<PriceSnapshot> {
  const response = await fetch("/api/prices", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not load prices.");
  return priceSnapshotSchema.parse(await response.json());
}
