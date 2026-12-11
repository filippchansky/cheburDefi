import {
  available,
  divideRatio,
  ratioScale,
  unavailable,
} from "@/entities/position/metric";

// Signed price changes: a lower boundary below the current price is negative.
// Pool prices are quote tokens per base token, never presumed to be USD.
export function positionRange(lower: bigint, upper: bigint, current: bigint) {
  if (lower <= BigInt(0) || upper <= lower || current <= BigInt(0)) {
    const invalid = unavailable("invalid-data");
    return {
      distanceToLower: invalid,
      distanceToUpper: invalid,
      width: invalid,
      priceLocation: invalid,
    };
  }
  return {
    distanceToLower: divideRatio(lower - current, current),
    distanceToUpper: divideRatio(upper - current, current),
    width: divideRatio(upper - lower, lower),
    // Deliberately not clamped: <0 and >=1 indicate a price outside the range.
    // Actual Uniswap in-range status still comes from ticks in the adapter.
    priceLocation: available(
      ((current - lower) * ratioScale) / (upper - lower),
    ),
  };
}
