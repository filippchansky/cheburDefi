import { describe, expect, it } from "vitest";

import {
  defaultPeriod,
  dayMs,
  intersectPositionLifetime,
  resolveDateRange,
} from "@/entities/position/period";

const now = Date.UTC(2026, 11, 9, 12);

describe("Liquidity analysis periods", () => {
  it.each([
    ["24H", 1],
    ["7D", 7],
    ["30D", 30],
    ["90D", 90],
  ] as const)("resolves %s as a UTC elapsed interval", (period, days) => {
    expect(resolveDateRange({ kind: "preset", period }, now)).toEqual({
      status: "available",
      value: { from: now - days * dayMs, to: now },
    });
  });

  it("defaults to 7D and does not invent an opening date for All time", () => {
    expect(defaultPeriod).toEqual({ kind: "preset", period: "7D" });
    expect(resolveDateRange({ kind: "all" }, now)).toEqual({
      status: "unavailable",
      reason: "unknown-open-date",
    });
    expect(resolveDateRange({ kind: "all" }, now, now - 2 * dayMs)).toEqual({
      status: "available",
      value: { from: now - 2 * dayMs, to: now },
    });
  });

  it("accepts custom endpoints without local timezone shifts or mutating input", () => {
    const range = { from: now - dayMs, to: now - dayMs / 2 };
    const resolved = resolveDateRange({ kind: "custom", range }, now);
    expect(resolved).toEqual({ status: "available", value: range });
    if (resolved.status === "available") expect(resolved.value).not.toBe(range);
  });

  it("clips a period to a recently opened or closed position's actual lifetime", () => {
    const period = { from: now - 90 * dayMs, to: now };
    expect(intersectPositionLifetime(period, now - dayMs / 2)).toEqual({
      status: "available",
      value: { from: now - dayMs / 2, to: now },
    });
    expect(
      intersectPositionLifetime(period, now - 10 * dayMs, now - 2 * dayMs),
    ).toEqual({
      status: "available",
      value: { from: now - 10 * dayMs, to: now - 2 * dayMs },
    });
    expect(intersectPositionLifetime(period, now + 1)).toEqual({
      status: "unavailable",
      reason: "no-overlap",
    });
    expect(
      intersectPositionLifetime(period, now - 100 * dayMs, period.from),
    ).toEqual({ status: "unavailable", reason: "no-overlap" });
  });

  it.each([
    { from: now, to: now },
    { from: now, to: now - 1 },
    { from: -1, to: now },
    { from: now - 1, to: now + 1 },
    { from: Number.NaN, to: now },
    { from: now - 0.5, to: now },
    { from: now, to: Number.POSITIVE_INFINITY },
  ])("rejects invalid or future custom ranges %j", (range) => {
    expect(resolveDateRange({ kind: "custom", range }, now)).toEqual({
      status: "unavailable",
      reason: "invalid-data",
    });
  });

  it("rejects corrupt lifetimes and timestamps", () => {
    const range = { from: now - dayMs, to: now };
    expect(intersectPositionLifetime(range, now, now - 1).status).toBe(
      "unavailable",
    );
    expect(resolveDateRange(defaultPeriod, Number.NaN).status).toBe(
      "unavailable",
    );
    expect(resolveDateRange({ kind: "all" }, now, now + 1).status).toBe(
      "unavailable",
    );
  });
});
