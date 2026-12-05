import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_ARBITRUM_RPC_URL: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.url({ protocol: /^https?$/ }).optional(),
  ),
});

const result = publicEnvSchema.safeParse({
  // Keep the explicit access: Next.js inlines NEXT_PUBLIC_* at build time.
  NEXT_PUBLIC_ARBITRUM_RPC_URL: process.env.NEXT_PUBLIC_ARBITRUM_RPC_URL,
});

if (!result.success) {
  // Do not echo the endpoint: it might contain credentials supplied by mistake.
  throw new Error(
    "NEXT_PUBLIC_ARBITRUM_RPC_URL must be an HTTP(S) URL or empty.",
  );
}

export const env = result.data;
