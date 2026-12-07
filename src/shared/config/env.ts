import { z } from "zod";

const publicRpcUrl = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.url({ protocol: /^https?$/ }).optional(),
);

const publicEnvSchema = z.object({
  NEXT_PUBLIC_ARBITRUM_RPC_URL: publicRpcUrl,
  NEXT_PUBLIC_ETHEREUM_RPC_URL: publicRpcUrl,
});

const result = publicEnvSchema.safeParse({
  // Keep the explicit access: Next.js inlines NEXT_PUBLIC_* at build time.
  NEXT_PUBLIC_ARBITRUM_RPC_URL: process.env.NEXT_PUBLIC_ARBITRUM_RPC_URL,
  NEXT_PUBLIC_ETHEREUM_RPC_URL: process.env.NEXT_PUBLIC_ETHEREUM_RPC_URL,
});

if (!result.success) {
  // Do not echo the endpoint: it might contain credentials supplied by mistake.
  const fields = [
    ...new Set(result.error.issues.map((issue) => issue.path[0])),
  ].join(", ");
  throw new Error(`${fields} must be an HTTP(S) URL or empty.`);
}

export const env = result.data;
