import { describe, expect, it, vi } from "vitest";
import { zeroAddress } from "viem";

import { readUniswapPositions } from "@/protocols/uniswap/read-positions";
import { Q96, Q128, sqrtRatioAtTick } from "@/protocols/uniswap/math";
import { chainTokens } from "@/shared/config/tokens";
import { testOwner, uniswapFixture } from "./uniswap-fixture";

const signal = () => new AbortController().signal;

describe("Uniswap v3 RPC adapter", () => {
  it("identifies unclaimed fees only when stored debt is zero", async () => {
    const { client, state } = uniswapFixture();
    const raw: [...(typeof state.positions)[0]] = [...state.positions[0]];
    raw[10] = BigInt(0);
    state.positions = [raw];
    state.global = Q128 * BigInt(2);
    const result = await readUniswapPositions(client, 1, testOwner, signal());
    const [known, mixed] = result.positions[0].assets;
    expect(known.collectableFees).toBe(raw[7]);
    expect(known.collectable).toBe(known.collectableFees);
    expect(mixed.collectableFees).toBeUndefined();
    expect(mixed.collectable).toBe(raw[7] + raw[11]);
  });
  it.each([
    [1, "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", "usdc"],
    [42161, "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", "usdc"],
    [42161, "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", "usdcE"],
  ] as const)(
    "includes WBTC on chain %s (%s / %s)",
    async (chainId, address, stableKey) => {
      const { client, state } = uniswapFixture(chainId);
      const stable =
        stableKey === "usdcE"
          ? chainTokens[42161].usdcE
          : chainTokens[chainId].usdc;
      const raw: [...(typeof state.positions)[0]] = [...state.positions[0]];
      raw[2] = address;
      raw[3] = stable.address;
      // token1/token0 raw ratio = 400, so 8/6 decimals gives 40,000 USDC per WBTC.
      raw[5] = 59880;
      raw[6] = 60000;
      state.positions = [raw];
      state.sqrtPrice = Q96 * BigInt(20);
      state.tick = 59917;
      const result = await readUniswapPositions(
        client,
        chainId,
        testOwner,
        signal(),
      );
      expect(result.unsupportedCount).toBe(BigInt(0));
      expect(result.failedCount).toBe(BigInt(0));
      expect(result.positions).toHaveLength(1);
      const position = result.positions[0];
      expect(position.assets.map((asset) => asset.symbol)).toEqual([
        "WBTC",
        stable.symbol,
      ]);
      expect(position.assets[0].decimals).toBe(8);
      expect(position.currentPrice).toBe(
        BigInt(40000) * BigInt(10) ** BigInt(18),
      );
      expect(position.priceLower).toBeLessThan(position.currentPrice);
      expect(position.priceUpper).toBeGreaterThan(position.currentPrice);
      expect(
        position.assets.every((asset) => asset.inLiquidity > BigInt(0)),
      ).toBe(true);
      expect(
        state.calls
          .filter((call) => call.method === "eth_call")
          .every((call) => call.block === "0x64"),
      ).toBe(true);
    },
  );

  it.each([1, 42161] as const)(
    "enumerates and reads a consistent snapshot on chain %s",
    async (chainId) => {
      const { client, state } = uniswapFixture(chainId);
      const result = await readUniswapPositions(
        client,
        chainId,
        testOwner,
        signal(),
      );
      expect(result.totalNfts).toBe(BigInt(1));
      expect(result.failedCount).toBe(BigInt(0));
      expect(result.positions).toHaveLength(1);
      expect(
        result.positions[0].assets.map((asset) => asset.symbol).sort(),
      ).toEqual(["USDC", "WETH"]);
      expect(result.positions[0].assets[0].collectable).toBe(BigInt(7));
      expect(result.positions[0].inRange).toBe(true);
      expect(result.positions[0].priceLower).toBeLessThan(
        result.positions[0].priceUpper,
      );
      expect(
        state.calls
          .filter((call) => call.method === "eth_call")
          .every((call) => call.block === "0x64"),
      ).toBe(true);
      expect(
        state.calls.every((call) =>
          ["eth_chainId", "eth_call", "eth_getBlockByNumber"].includes(
            call.method,
          ),
        ),
      ).toBe(true);
    },
  );

  it("keeps USDC.e separate on Arbitrum and excludes unrelated pairs", async () => {
    const { client, state } = uniswapFixture(42161);
    const raw = state.positions[0];
    const bridged: [...typeof raw] = [...raw];
    bridged[3] = chainTokens[42161].usdcE.address;
    const unsupported: [...typeof raw] = [...raw];
    unsupported[2] = zeroAddress;
    state.positions = [bridged, unsupported];
    const result = await readUniswapPositions(
      client,
      42161,
      testOwner,
      signal(),
    );
    expect(result.unsupportedCount).toBe(BigInt(1));
    expect(result.failedCount).toBe(BigInt(0));
    expect(result.positions[0].assets[1].symbol).toBe("USDC.e");
    expect(result.positions[0].assets[1].priceId).toBe(
      chainTokens[42161].usdcE.priceId,
    );
  });

  it("deduplicates pool/tick reads, paginates without truncation and caps RPC concurrency", async () => {
    const { client, state } = uniswapFixture();
    state.positions = Array.from({ length: 23 }, () => state.positions[0]);
    state.latency = 1;
    const result = await readUniswapPositions(client, 1, testOwner, signal());
    expect(result.positions).toHaveLength(23);
    expect(
      state.calls.filter((call) => call.functionName === "slot0"),
    ).toHaveLength(1);
    expect(
      state.calls.filter((call) => call.functionName === "ticks"),
    ).toHaveLength(2);
    expect(state.maxActive).toBeLessThanOrEqual(4);
  });

  it("records failed NFTs without treating them as empty or hiding good positions", async () => {
    const { client, state } = uniswapFixture();
    state.positions.push(state.positions[0]);
    state.failIds.add(BigInt(2));
    const result = await readUniswapPositions(client, 1, testOwner, signal());
    expect(result.positions).toHaveLength(1);
    expect(result.failedCount).toBe(BigInt(1));
    expect(result.emptyCount).toBe(BigInt(0));
  });

  it("keeps zero-liquidity NFTs with collectable funds, without requiring cleared ticks", async () => {
    const { client, state } = uniswapFixture();
    const raw = state.positions[0];
    const emptyLiquidity: [...typeof raw] = [...raw];
    emptyLiquidity[7] = BigInt(0);
    state.positions = [emptyLiquidity];
    state.initialized = false;
    const result = await readUniswapPositions(client, 1, testOwner, signal());
    expect(result.positions[0].assets[0].inLiquidity).toBe(BigInt(0));
    expect(result.positions[0].assets[0].collectable).toBe(BigInt(7));
    expect(state.calls.some((call) => call.functionName === "ticks")).toBe(
      false,
    );
  });

  it("counts truly empty NFTs and reports an empty wallet successfully", async () => {
    const { client, state } = uniswapFixture();
    const raw = state.positions[0];
    const empty: [...typeof raw] = [...raw];
    empty[7] = BigInt(0);
    empty[10] = BigInt(0);
    empty[11] = BigInt(0);
    state.positions = [empty];
    expect(
      (await readUniswapPositions(client, 1, testOwner, signal())).emptyCount,
    ).toBe(BigInt(1));
    state.positions = [];
    expect(
      (await readUniswapPositions(client, 1, testOwner, signal())).positions,
    ).toEqual([]);
  });

  it.each(["wrong chain", "discovery", "reorg"])(
    "rejects %s failures with a sanitized error",
    async (failure) => {
      const { client, state } = uniswapFixture();
      if (failure === "wrong chain") state.chainResponse = 42161;
      if (failure === "discovery") state.failFunctions.add("balanceOf");
      if (failure === "reorg") state.reorg = true;
      await expect(
        readUniswapPositions(client, 1, testOwner, signal()),
      ).rejects.toThrow(
        "Could not load a consistent Uniswap v3 snapshot. Please retry.",
      );
    },
  );

  it("excludes a position at its upper tick and cancels before further reads", async () => {
    const { client, state } = uniswapFixture();
    state.tick = 60;
    state.sqrtPrice = sqrtRatioAtTick(60);
    expect(
      (await readUniswapPositions(client, 1, testOwner, signal())).positions[0]
        .inRange,
    ).toBe(false);
    state.calls = [];
    const controller = new AbortController();
    controller.abort();
    await expect(
      readUniswapPositions(client, 1, testOwner, controller.signal),
    ).rejects.toThrow();
    expect(state.calls).toHaveLength(0);
  });

  it("rejects malformed or unavailable pools without producing zero-valued positions", async () => {
    for (const failure of ["pair", "price", "ticks", "slot0"] as const) {
      const { client, state } = uniswapFixture();
      if (failure === "pair") state.malformedPool = true;
      if (failure === "price") state.tick = 100;
      if (failure === "ticks") state.initialized = false;
      if (failure === "slot0") state.failFunctions.add("slot0");
      const result = await readUniswapPositions(client, 1, testOwner, signal());
      expect(result.positions).toEqual([]);
      expect(result.failedCount).toBe(BigInt(1));
    }
  });

  it("cancels stalled RPCs promptly and discards queued enumeration work", async () => {
    const { client, state } = uniswapFixture();
    state.positions = Array.from({ length: 25 }, () => state.positions[0]);
    state.hangFunction = "tokenOfOwnerByIndex";
    const controller = new AbortController();
    const reading = readUniswapPositions(
      client,
      1,
      testOwner,
      controller.signal,
    );
    const rejected = expect(reading).rejects.toThrow();
    await vi.waitFor(() =>
      expect(
        state.calls.filter(
          (call) => call.functionName === "tokenOfOwnerByIndex",
        ),
      ).toHaveLength(4),
    );
    controller.abort();
    await rejected;
    expect(
      state.calls.filter((call) => call.functionName === "tokenOfOwnerByIndex"),
    ).toHaveLength(4);
    expect(state.calls.some((call) => call.functionName === "positions")).toBe(
      false,
    );
  });
});
