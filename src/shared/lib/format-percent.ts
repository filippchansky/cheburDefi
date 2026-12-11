// Input is a ratio with 18 decimals: 10^18 = 100%. Round half away from zero.
export function formatPercent(ratio: bigint, decimals = 2): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 6)
    throw new Error("Invalid percent precision.");
  const absolute = ratio < BigInt(0) ? -ratio : ratio;
  const divisor = BigInt(10) ** BigInt(16 - decimals);
  const rounded = (absolute + divisor / BigInt(2)) / divisor;
  const scale = BigInt(10) ** BigInt(decimals);
  const fraction = decimals
    ? `.${(rounded % scale).toString().padStart(decimals, "0")}`
    : "";
  const sign = ratio < BigInt(0) ? "-" : "";
  return `${sign}${(rounded / scale).toLocaleString("en-US")}${fraction}%`;
}
