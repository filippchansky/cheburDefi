import {
  available,
  unavailable,
  type Metric,
} from "@/entities/position/metric";

export const dayMs = 86_400_000;
// UTC Unix milliseconds. Every interval is [from, to), including custom ranges.
export type DateRange = { from: number; to: number };
export type PeriodSelection =
  | { kind: "preset"; period: "24H" | "7D" | "30D" | "90D" }
  | { kind: "all" }
  | { kind: "custom"; range: DateRange };

export const defaultPeriod = { kind: "preset", period: "7D" } as const;

export function validTimestamp(value: number): boolean {
  return (
    Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000
  );
}

export function validDateRange(range: DateRange): boolean {
  return (
    validTimestamp(range.from) &&
    validTimestamp(range.to) &&
    range.from < range.to
  );
}

export function resolveDateRange(
  selection: PeriodSelection,
  now: number,
  openedAt?: number,
): Metric<DateRange> {
  if (
    !validTimestamp(now) ||
    (openedAt !== undefined && (!validTimestamp(openedAt) || openedAt > now))
  )
    return unavailable("invalid-data");
  if (selection.kind === "custom") {
    return validDateRange(selection.range) && selection.range.to <= now
      ? available({ ...selection.range })
      : unavailable("invalid-data");
  }
  if (selection.kind === "all") {
    if (openedAt === undefined) return unavailable("unknown-open-date");
    return openedAt < now
      ? available({ from: openedAt, to: now })
      : unavailable("no-overlap");
  }
  const days = { "24H": 1, "7D": 7, "30D": 30, "90D": 90 }[selection.period];
  const range = { from: Math.max(0, now - days * dayMs), to: now };
  return validDateRange(range) ? available(range) : unavailable("no-overlap");
}

export function intersectPositionLifetime(
  range: DateRange,
  openedAt: number,
  closedAt?: number,
): Metric<DateRange> {
  if (
    !validDateRange(range) ||
    !validTimestamp(openedAt) ||
    (closedAt !== undefined &&
      (!validTimestamp(closedAt) || closedAt < openedAt))
  )
    return unavailable("invalid-data");
  const effective = {
    from: Math.max(range.from, openedAt),
    to: Math.min(range.to, closedAt ?? range.to),
  };
  return effective.from < effective.to
    ? available(effective)
    : unavailable("no-overlap");
}
