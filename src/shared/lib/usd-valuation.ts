import { parseUnits } from "viem";

import type { AssetQuote } from "@/shared/api/asset-prices";
import { balanceMaxAgeMs, priceMaxAgeMs } from "@/shared/config/asset-prices";

const usdDecimals = 18;
const cent = BigInt(10) ** BigInt(usdDecimals - 2);

export type ValuedBalance = {
  value?: bigint;
  decimals: number;
  updatedAt: number;
  isError: boolean;
  quote?: AssetQuote;
};

export function valueInUsd(
  value: bigint,
  decimals: number,
  quote: AssetQuote,
): bigint {
  return (
    (value * parseUnits(quote.usd, usdDecimals)) /
    BigInt(10) ** BigInt(decimals)
  );
}

// USD amounts stay in bigint, including summation and rounding to cents.
export function formatUsd(value: bigint): string {
  const sign = value < BigInt(0) ? "-" : "";
  const absolute = value < BigInt(0) ? -value : value;
  if (absolute > BigInt(0) && absolute < cent) return `${sign}<$0.01`;
  const cents = (absolute + cent / BigInt(2)) / cent;
  return `${sign}$${(cents / BigInt(100)).toLocaleString("en-US")}.${(cents % BigInt(100)).toString().padStart(2, "0")}`;
}

export function assetValuation(balance: ValuedBalance, now: number) {
  const balanceStale =
    balance.isError || now - balance.updatedAt > balanceMaxAgeMs;
  if (balance.value === undefined) return { usd: undefined, stale: false };
  // A confirmed zero can be valued without a market quote.
  if (balance.value === BigInt(0))
    return { usd: BigInt(0), stale: balanceStale };
  if (!balance.quote || balance.quote.updatedAt > now + 60_000)
    return { usd: undefined, stale: false };
  return {
    usd: valueInUsd(balance.value, balance.decimals, balance.quote),
    stale: balanceStale || now - balance.quote.updatedAt > priceMaxAgeMs,
  };
}

export function sumValuation(balances: ValuedBalance[], now: number) {
  const values = balances.map((balance) => assetValuation(balance, now));
  return {
    usd: values.reduce(
      (total, value) => total + (value.usd ?? BigInt(0)),
      BigInt(0),
    ),
    valuedCount: values.filter((value) => value.usd !== undefined).length,
    totalCount: balances.length,
    stale: values.some((value) => value.stale),
  };
}
