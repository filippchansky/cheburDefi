// An unavailable metric is never a financial zero. Ratios use 18 decimal places:
// 10^18 = 100%. USD amounts also use 18 decimals; token amounts use token decimals.
export const ratioScale = BigInt(10) ** BigInt(18);

export type UnavailableReason =
  | "history-unavailable"
  | "incomplete-history"
  | "unknown-open-date"
  | "mixed-principal-and-fees"
  | "missing-price"
  | "zero-denominator"
  | "invalid-data"
  | "no-overlap";

export type Metric<T> =
  | { status: "available"; value: T }
  | { status: "unavailable"; reason: UnavailableReason };

export function available<T>(value: T): Metric<T> {
  return { status: "available", value };
}

export function unavailable<T = never>(reason: UnavailableReason): Metric<T> {
  return { status: "unavailable", reason };
}

export function divideRatio(
  numerator: bigint,
  denominator: bigint,
): Metric<bigint> {
  return denominator <= BigInt(0)
    ? unavailable("zero-denominator")
    : available((numerator * ratioScale) / denominator);
}
