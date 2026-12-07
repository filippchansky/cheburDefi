import { cacheLife } from "next/cache";
import { connection } from "next/server";

import { fetchProviderPrices } from "@/shared/api/asset-prices";

async function getCachedPrices() {
  "use cache";
  cacheLife({ stale: 0, revalidate: 60, expire: 300 });
  return fetchProviderPrices();
}

export async function GET() {
  // Runtime only: builds do not depend on availability of an external price API.
  await connection();
  try {
    return Response.json(await getCachedPrices(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    // Never forward upstream response bodies, endpoint details or exception messages.
    return Response.json(
      { error: "Prices are temporarily unavailable." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
