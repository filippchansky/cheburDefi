import { describe, expect, it } from "vitest";
import { getAddress } from "viem";

import type { PositionSnapshot } from "@/entities/position/position";
import {
  buildLiquidityPortfolio,
  type LiquidityNetworkInput,
} from "@/features/uniswap-positions/build-liquidity-portfolio";
import { readUniswapPositions } from "@/protocols/uniswap/read-positions";
import type { PriceSnapshot } from "@/shared/api/asset-prices";
import { priceIds } from "@/shared/config/asset-prices";
import { testOwner, uniswapFixture } from "./uniswap-fixture";

const now = Date.UTC(2026, 11, 9, 12);
const quotes: PriceSnapshot = {
  source: "DefiLlama",
  quotes: Object.fromEntries(
    Object.values(priceIds).map((id) => [
      id,
      { usd: "1.00000000", updatedAt: now },
    ]),
  ),
};

async function snapshots() {
  return Promise.all(
    ([1, 42161] as const).map(
      async (
        chainId,
      ): Promise<LiquidityNetworkInput & { snapshot: PositionSnapshot }> => {
        const { client, state } = uniswapFixture(chainId);
        state.timestamp = now / 1000;
        const snapshot = await readUniswapPositions(
          client,
          chainId,
          testOwner,
          new AbortController().signal,
        );
        return { chainId, snapshot, isError: false };
      },
    ),
  );
}

describe("Real Uniswap snapshots projected into Liquidity Pools", () => {
  it("preserves source blocks, pool identity, quantities and exact valuation subtotals", async () => {
    const inputs = await snapshots();
    const portfolio = buildLiquidityPortfolio(
      testOwner,
      inputs,
      quotes,
      now,
      false,
    );
    expect(portfolio.partial).toBe(false);
    expect(portfolio.stale).toBe(false);
    expect(portfolio.hasValue).toBe(true);
    expect(portfolio.positions).toHaveLength(2);
    expect(portfolio.summary.activePositions).toBe(2);
    for (const position of portfolio.positions) {
      expect(position.pool.protocol).toBe("uniswap-v3");
      expect(position.source).toEqual({
        kind: "rpc",
        owner: testOwner,
        blockNumber: BigInt(100),
        timestamp: now,
      });
      const source = inputs.find(
        (input) => input.chainId === position.pool.chainId,
      )!.snapshot.positions[0];
      expect(position.assets).toEqual(source.assets);
      expect(position.pool.address).toBe(source.pool);
      expect(position.pool.feeMillionths).toBe(source.fee);
    }
    expect(portfolio.positions[0].pool.id).not.toBe(
      portfolio.positions[1].pool.id,
    );
    const total = portfolio.positions.reduce(
      (sum, position) => sum + position.current.total.usd,
      BigInt(0),
    );
    expect(portfolio.summary.total.usd).toBe(total);
    // At these test quotes values are exact; collectable principal is included once.
    expect(
      portfolio.summary.liquidity.usd + portfolio.summary.collectable.usd,
    ).toBe(total);
  });

  it("never turns collectable assets into earned fees, age or historical returns", async () => {
    const portfolio = buildLiquidityPortfolio(
      testOwner,
      await snapshots(),
      quotes,
      now,
      false,
    );
    for (const position of portfolio.positions) {
      expect(position.unclaimedFeesUsd).toEqual({
        status: "unavailable",
        reason: "mixed-principal-and-fees",
      });
      expect(position.openedAt).toEqual({
        status: "unavailable",
        reason: "unknown-open-date",
      });
      expect(position.ageMs.status).toBe("unavailable");
      expect(
        Object.values(position.performance).every(
          (metric) =>
            metric.status === "unavailable" &&
            metric.reason === "history-unavailable",
        ),
      ).toBe(true);
    }
  });

  it("exposes real identifiable current fees without treating them as period earnings", async () => {
    const inputs = await snapshots();
    const { client, state } = uniswapFixture(1);
    state.timestamp = now / 1000;
    const raw: [...(typeof state.positions)[0]] = [...state.positions[0]];
    raw[10] = raw[11] = BigInt(0);
    state.positions = [raw];
    inputs[0].snapshot = await readUniswapPositions(
      client,
      1,
      testOwner,
      new AbortController().signal,
    );
    const portfolio = buildLiquidityPortfolio(
      testOwner,
      inputs,
      undefined,
      now,
      false,
    );
    const position = portfolio.positions.find(
      (value) => value.pool.chainId === 1,
    )!;
    // Both debts and new growth are zero: the current fees are known zero,
    // even without prices. They still do not prove zero fees for a past period.
    expect(position.unclaimedFeesUsd).toEqual({
      status: "available",
      value: BigInt(0),
    });
    expect(position.performance.feesEarned).toEqual({
      status: "unavailable",
      reason: "history-unavailable",
    });
    expect(portfolio.summary.unclaimedFees.valuedCount).toBe(2);
    expect(portfolio.summary.unclaimedFees.totalCount).toBe(4);
    state.global *= BigInt(2);
    inputs[0].snapshot = await readUniswapPositions(
      client,
      1,
      testOwner,
      new AbortController().signal,
    );
    expect(
      buildLiquidityPortfolio(
        testOwner,
        inputs,
        undefined,
        now,
        false,
      ).positions.find((value) => value.pool.chainId === 1)?.unclaimedFeesUsd,
    ).toEqual({ status: "unavailable", reason: "missing-price" });
    expect(
      buildLiquidityPortfolio(
        testOwner,
        inputs,
        quotes,
        now,
        false,
      ).positions.find((value) => value.pool.chainId === 1)?.unclaimedFeesUsd
        .status,
    ).toBe("available");
  });

  it("keeps zero-liquidity NFTs distinct from proven closed positions", async () => {
    const inputs = await snapshots();
    const position = inputs[0].snapshot.positions[0];
    position.liquidity = BigInt(0);
    position.assets.forEach((asset) => {
      asset.inLiquidity = BigInt(0);
    });
    inputs[1].snapshot.positions[0].inRange = false;
    const portfolio = buildLiquidityPortfolio(
      testOwner,
      inputs,
      quotes,
      now,
      false,
    );
    expect(portfolio.summary.activePositions).toBe(1);
    expect(portfolio.summary.outOfRangePositions).toBe(1);
    expect(portfolio.summary.noLiquidityPositions).toBe(1);
    expect(
      portfolio.positions.find((value) => value.id === position.id)?.status,
    ).toBe("no-liquidity");
  });

  it("marks missing prices as partial and never presents an unavailable total as known zero", async () => {
    const inputs = await snapshots();
    const portfolio = buildLiquidityPortfolio(
      testOwner,
      inputs,
      undefined,
      now,
      false,
    );
    expect(portfolio.partial).toBe(true);
    expect(portfolio.hasValue).toBe(false);
    expect(portfolio.summary.total.valuedCount).toBe(0);
    inputs.forEach((input) => {
      input.snapshot.positions = [];
    });
    const empty = buildLiquidityPortfolio(
      testOwner,
      inputs,
      undefined,
      now,
      false,
    );
    expect(empty.partial).toBe(false);
    expect(empty.hasValue).toBe(true);
    expect(empty.summary.total.usd).toBe(BigInt(0));
  });

  it("retains known data during failed refreshes and flags unavailable networks or NFTs", async () => {
    const inputs = await snapshots();
    const before = buildLiquidityPortfolio(
      testOwner,
      inputs,
      quotes,
      now,
      false,
    );
    inputs[0].isError = true;
    const retained = buildLiquidityPortfolio(
      testOwner,
      inputs,
      quotes,
      now,
      true,
    );
    expect(retained.stale).toBe(true);
    expect(retained.summary.total.usd).toBe(before.summary.total.usd);
    expect(
      retained.positions.every((position) => position.current.total.stale),
    ).toBe(true);
    inputs[0].snapshot.failedCount = BigInt(1);
    expect(
      buildLiquidityPortfolio(testOwner, inputs, quotes, now, false).partial,
    ).toBe(true);
    const incomplete = buildLiquidityPortfolio(
      testOwner,
      [inputs[1]],
      quotes,
      now,
      false,
    );
    expect(incomplete.partial).toBe(true);
    expect(incomplete.positions).toHaveLength(1);
    const unavailable = buildLiquidityPortfolio(
      testOwner,
      [{ chainId: 1, isError: true }],
      quotes,
      now,
      false,
    );
    expect(unavailable.hasValue).toBe(false);
    expect(unavailable.partial).toBe(true);
  });

  it("rejects snapshots for another owner, wrong chain or duplicate network input", async () => {
    const inputs = await snapshots();
    const otherOwner = getAddress("0x2222222222222222222222222222222222222222");
    const other = buildLiquidityPortfolio(
      otherOwner,
      inputs,
      quotes,
      now,
      false,
    );
    expect(other.positions).toHaveLength(0);
    expect(other.hasValue).toBe(false);
    const wrongChain = buildLiquidityPortfolio(
      testOwner,
      [{ chainId: 42161, snapshot: inputs[0].snapshot, isError: false }],
      quotes,
      now,
      false,
    );
    expect(wrongChain.positions).toHaveLength(0);
    const duplicate = buildLiquidityPortfolio(
      testOwner,
      [inputs[0], inputs[0], inputs[1]],
      quotes,
      now,
      false,
    );
    expect(duplicate.positions).toHaveLength(1);
    expect(duplicate.partial).toBe(true);
  });

  it.each([now - 16 * 60_000, now + 120_000])(
    "marks source timestamp %s as stale even when prices are recent",
    async (timestamp) => {
      const inputs = await snapshots();
      inputs[0].snapshot.blockTimestamp = timestamp;
      const portfolio = buildLiquidityPortfolio(
        testOwner,
        inputs,
        quotes,
        now,
        false,
      );
      expect(portfolio.stale).toBe(true);
      expect(
        portfolio.positions.find((position) => position.pool.chainId === 1)
          ?.current.total.stale,
      ).toBe(true);
    },
  );
});
