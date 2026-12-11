import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { parseUnits } from "viem";

import { buildLiquidityPortfolio } from "@/features/uniswap-positions/build-liquidity-portfolio";
import { MetricHint } from "@/features/uniswap-positions/financial-metric";
import { customDateRange } from "@/features/uniswap-positions/liquidity-period-selector";
import { PriceRangeIndicator } from "@/features/uniswap-positions/liquidity-position-card";
import {
  canSortBy,
  initialFilters,
  selectPositions,
} from "@/features/uniswap-positions/position-filters";
import {
  liquidityViewStorageKey,
  useLiquidityView,
} from "@/features/uniswap-positions/use-liquidity-view";
import { positionRange } from "@/entities/position/range";
import { readUniswapPositions } from "@/protocols/uniswap/read-positions";
import { priceIds } from "@/shared/config/asset-prices";
import { testOwner, uniswapFixture } from "./uniswap-fixture";

const now = Date.UTC(2026, 11, 9, 12);
async function positions() {
  const inputs = await Promise.all(
    ([1, 42161] as const).map(async (chainId) => {
      const { client, state } = uniswapFixture(chainId);
      state.timestamp = now / 1000;
      return {
        chainId,
        isError: false,
        snapshot: await readUniswapPositions(
          client,
          chainId,
          testOwner,
          new AbortController().signal,
        ),
      };
    }),
  );
  return buildLiquidityPortfolio(
    testOwner,
    inputs,
    {
      source: "DefiLlama",
      quotes: Object.fromEntries(
        Object.values(priceIds).map((id) => [
          id,
          { usd: "1.00000000", updatedAt: now },
        ]),
      ),
    },
    now,
    false,
  ).positions;
}
afterEach(cleanup);

describe("Liquidity position filtering and ordering", () => {
  it("combines network, token, status and active filters", async () => {
    const source = await positions();
    source.find((position) => position.pool.chainId === 42161)!.status =
      "no-liquidity";
    const sort = { key: "liquidity", direction: "desc" } as const;
    expect(
      selectPositions(
        source,
        {
          ...initialFilters,
          network: "1",
          token: "USDC",
          status: "in-range",
          lifecycle: "active",
        },
        sort,
      ).map((position) => position.pool.chainId),
    ).toEqual([1]);
    expect(
      selectPositions(source, { ...initialFilters, lifecycle: "active" }, sort),
    ).toHaveLength(1);
    expect(
      selectPositions(source, { ...initialFilters, lifecycle: "closed" }, sort),
    ).toHaveLength(0);
    expect(
      selectPositions(source, { ...initialFilters, token: "USDC.e" }, sort),
    ).toHaveLength(0);
  });

  it("searches either token order with optional slashes, as well as NFT and pool IDs", async () => {
    const source = await positions();
    for (const search of [
      "weth/usdc",
      " USDC / WETH ",
      "NFT #1",
      source[0].pool.address.toUpperCase(),
    ])
      expect(
        selectPositions(
          source,
          { ...initialFilters, search },
          { key: "liquidity", direction: "desc" },
        ),
      ).toHaveLength(2);
  });

  it("orders large bigint values without float conversion and keeps partial estimates last", async () => {
    const source = await positions();
    source[0].current.inLiquidity.usd = BigInt("900719925474099300001");
    source[1].current.inLiquidity.usd = BigInt("900719925474099300002");
    const original = source.map((position) => position.id);
    expect(
      selectPositions(source, initialFilters, {
        key: "liquidity",
        direction: "desc",
      })[0].id,
    ).toBe(source[1].id);
    expect(source.map((position) => position.id)).toEqual(original);
    source[1].current.inLiquidity.valuedCount = 1;
    for (const direction of ["asc", "desc"] as const)
      expect(
        selectPositions(source, initialFilters, {
          key: "liquidity",
          direction,
        })[1].id,
      ).toBe(source[1].id);
    expect(canSortBy(source, "apr")).toBe(false);
  });

  it("ranks a confirmed zero separately from an unavailable fee value", async () => {
    const source = await positions();
    source[1].unclaimedFeesUsd = { status: "available", value: BigInt(0) };
    expect(canSortBy(source, "unclaimed")).toBe(true);
    expect(
      selectPositions(source, initialFilters, {
        key: "unclaimed",
        direction: "asc",
      })[0].id,
    ).toBe(source[1].id);
  });
});

describe("Custom analysis dates", () => {
  it("includes the end date and clips today to now using UTC boundaries", () => {
    expect(customDateRange("2026-12-01", "2026-12-02", now)).toEqual({
      from: Date.UTC(2026, 11, 1),
      to: Date.UTC(2026, 11, 3),
    });
    expect(customDateRange("2026-12-09", "2026-12-09", now)).toEqual({
      from: Date.UTC(2026, 11, 9),
      to: now,
    });
  });
  it.each([
    ["2026-02-30", "2026-03-01"],
    ["2026-12-09", "2026-12-08"],
    ["2026-12-10", "2026-12-11"],
    ["", "2026-12-09"],
  ])("rejects %s to %s", (start, end) => {
    expect(customDateRange(start, end, now)).toBeUndefined();
  });
});

describe("Accessible presentation and persisted view", () => {
  it("shows financial help on focus/click and dismisses it with Escape", () => {
    render(
      <MetricHint label="Fee APR" text="Requires verified fee history." />,
    );
    const hint = screen.getByRole("button", { name: "About Fee APR" });
    fireEvent.focus(hint);
    fireEvent.click(hint);
    expect(screen.getByRole("tooltip").textContent).toBe(
      "Requires verified fee history.",
    );
    fireEvent.keyDown(hint, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("keeps out-of-range markers outside the active band with explicit text", async () => {
    const [position] = await positions();
    position.price = {
      lower: parseUnits("80", 18),
      upper: parseUnits("120", 18),
      current: parseUnits("60", 18),
    };
    position.range = positionRange(
      position.price.lower,
      position.price.upper,
      position.price.current,
    );
    const view = render(<PriceRangeIndicator position={position} />);
    expect(
      screen
        .getByLabelText("Price below range")
        .getAttribute("data-range-position"),
    ).toBe("below");
    expect(screen.getByText(/Below range/)).toBeTruthy();
    const marker = view.container.querySelector<HTMLElement>("span[style]")!;
    expect(Number.parseFloat(marker.style.left)).toBeLessThan(15);
    position.price.current = parseUnits("140", 18);
    position.range = positionRange(
      position.price.lower,
      position.price.upper,
      position.price.current,
    );
    view.rerender(<PriceRangeIndicator position={position} />);
    expect(screen.getByLabelText("Price above range")).toBeTruthy();
    expect(
      Number.parseFloat(
        view.container.querySelector<HTMLElement>("span[style]")!.style.left,
      ),
    ).toBeGreaterThan(85);
  });

  it("keeps SSR neutral while restoring a validated view after hydration", () => {
    function Probe() {
      const [view] = useLiquidityView();
      return <p>{view}</p>;
    }
    window.localStorage.setItem(liquidityViewStorageKey, "table");
    expect(renderToString(<Probe />)).toContain("cards");
    const mounted = render(<Probe />);
    expect(screen.getByText("table")).toBeTruthy();
    mounted.unmount();
    window.localStorage.setItem(liquidityViewStorageKey, "invalid-data");
    render(<Probe />);
    expect(screen.getByText("cards")).toBeTruthy();
    window.localStorage.removeItem(liquidityViewStorageKey);
  });
});
