import { getAddress, zeroAddress, type Address, type PublicClient } from "viem";

import type {
  LiquidityPosition,
  PositionSnapshot,
} from "@/entities/position/position";
import type { SupportedChainId } from "@/shared/config/chains";
import {
  factoryAbi,
  poolAbi,
  positionManagerAbi,
} from "@/protocols/uniswap/abi";
import { supportedPair, uniswapV3 } from "@/protocols/uniswap/config";
import {
  amountsForLiquidity,
  collectableAmount,
  sqrtRatioAtTick,
  stablecoinPerToken,
} from "@/protocols/uniswap/math";

// Bound every RPC, including calls shared by multiple positions. Cancellation stops
// queued work; already dispatched HTTP requests can finish but cannot publish data.
function rpcQueue(signal: AbortSignal) {
  let active = 0;
  const queue: (() => void)[] = [];
  const pending = new Set<() => void>();
  const cancel = () => {
    queue.length = 0;
    for (const reject of pending) reject();
    pending.clear();
  };
  signal.addEventListener("abort", cancel, { once: true });
  function run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (signal.aborted) {
        reject(signal.reason);
        return;
      }
      const abort = () => reject(signal.reason);
      pending.add(abort);
      const start = () => {
        active++;
        Promise.resolve()
          .then(() => {
            signal.throwIfAborted();
            return task();
          })
          .then((value) => {
            signal.throwIfAborted();
            resolve(value);
          }, reject)
          .catch(reject)
          .finally(() => {
            pending.delete(abort);
            active--;
            if (!signal.aborted) queue.shift()?.();
          });
      };
      if (active < 4) start();
      else queue.push(start);
    });
  }
  return { run, dispose: () => signal.removeEventListener("abort", cancel) };
}

export async function readUniswapPositions(
  client: PublicClient,
  chainId: SupportedChainId,
  owner: Address,
  cancellation: AbortSignal,
): Promise<PositionSnapshot> {
  const signal = AbortSignal.any([cancellation, AbortSignal.timeout(90_000)]);
  const { run, dispose } = rpcQueue(signal);
  const deployment = uniswapV3[chainId];
  try {
    owner = getAddress(owner);
    if (
      client.chain?.id !== chainId ||
      (await run(() => client.getChainId())) !== chainId
    )
      throw new Error("Wrong network.");
    const block = await run(() => client.getBlock({ blockTag: "latest" }));
    if (
      block.number === null ||
      !block.hash ||
      block.timestamp > BigInt(Math.floor(Number.MAX_SAFE_INTEGER / 1000)) ||
      Number(block.timestamp) * 1000 > Date.now() + 60_000
    )
      throw new Error("Invalid block.");
    const blockNumber = block.number;
    const manager = {
      address: deployment.manager,
      abi: positionManagerAbi,
      blockNumber,
    } as const;
    const totalNfts = await run(() =>
      client.readContract({
        ...manager,
        functionName: "balanceOf",
        args: [owner],
      }),
    );
    const snapshot: PositionSnapshot = {
      chainId,
      owner,
      blockNumber,
      blockTimestamp: Number(block.timestamp) * 1000,
      totalNfts,
      unsupportedCount: BigInt(0),
      emptyCount: BigInt(0),
      failedCount: BigInt(0),
      positions: [],
    };
    const pools = new Map<string, ReturnType<typeof loadPool>>();
    const seenIds = new Set<bigint>();
    const ticks = new Map<string, ReturnType<typeof loadTick>>();
    const loadTick = (pool: Address, tick: number) =>
      run(() =>
        client.readContract({
          address: pool,
          abi: poolAbi,
          blockNumber,
          functionName: "ticks",
          args: [tick],
        }),
      );
    function tickState(pool: Address, tick: number) {
      const key = `${pool}:${tick}`;
      let state = ticks.get(key);
      if (!state) {
        state = loadTick(pool, tick);
        ticks.set(key, state);
      }
      return state;
    }
    async function loadPool(token0: Address, token1: Address, fee: number) {
      const address = await run(() =>
        client.readContract({
          address: deployment.factory,
          abi: factoryAbi,
          blockNumber,
          functionName: "getPool",
          args: [token0, token1, fee],
        }),
      );
      if (address === zeroAddress) throw new Error("Pool missing.");
      const at = { address, abi: poolAbi, blockNumber } as const;
      const [slot, first, second, poolFee, global0, global1] =
        await Promise.all([
          run(() => client.readContract({ ...at, functionName: "slot0" })),
          run(() => client.readContract({ ...at, functionName: "token0" })),
          run(() => client.readContract({ ...at, functionName: "token1" })),
          run(() => client.readContract({ ...at, functionName: "fee" })),
          run(() =>
            client.readContract({
              ...at,
              functionName: "feeGrowthGlobal0X128",
            }),
          ),
          run(() =>
            client.readContract({
              ...at,
              functionName: "feeGrowthGlobal1X128",
            }),
          ),
        ]);
      if (
        getAddress(first) !== getAddress(token0) ||
        getAddress(second) !== getAddress(token1) ||
        poolFee !== fee ||
        slot[0] < sqrtRatioAtTick(-887272) ||
        slot[0] >= sqrtRatioAtTick(887272)
      )
        throw new Error("Invalid pool.");
      if (
        slot[1] < -887272 ||
        slot[1] >= 887272 ||
        slot[0] < sqrtRatioAtTick(slot[1]) ||
        slot[0] > sqrtRatioAtTick(slot[1] + 1)
      )
        throw new Error("Inconsistent pool price.");
      return {
        address,
        sqrtPrice: slot[0],
        tick: slot[1],
        global: [global0, global1] as const,
      };
    }
    async function loadPosition(
      index: bigint,
    ): Promise<LiquidityPosition | "unsupported" | "empty"> {
      const tokenId = await run(() =>
        client.readContract({
          ...manager,
          functionName: "tokenOfOwnerByIndex",
          args: [owner, index],
        }),
      );
      if (seenIds.has(tokenId)) throw new Error("Duplicate position.");
      seenIds.add(tokenId);
      const raw = await run(() =>
        client.readContract({
          ...manager,
          functionName: "positions",
          args: [tokenId],
        }),
      );
      const [, , token0, token1, fee, tickLower, tickUpper, liquidity] = raw;
      const pair = supportedPair(chainId, token0, token1);
      if (!pair) return "unsupported";
      const lower = sqrtRatioAtTick(tickLower);
      const upper = sqrtRatioAtTick(tickUpper);
      if (lower >= upper) throw new Error("Invalid range.");
      if (
        liquidity === BigInt(0) &&
        raw[10] === BigInt(0) &&
        raw[11] === BigInt(0)
      )
        return "empty";
      const key = `${token0.toLowerCase()}:${token1.toLowerCase()}:${fee}`;
      let poolPromise = pools.get(key);
      if (!poolPromise) {
        poolPromise = loadPool(token0, token1, fee);
        pools.set(key, poolPromise);
      }
      const pool = await poolPromise;
      // Burned liquidity can clear ticks. With zero liquidity, no new fees accrue.
      const boundaries =
        liquidity === BigInt(0)
          ? undefined
          : await Promise.all([
              tickState(pool.address, tickLower),
              tickState(pool.address, tickUpper),
            ]);
      if (boundaries && boundaries.some((tick) => !tick[7]))
        throw new Error("Missing tick.");
      const amounts = amountsForLiquidity(
        pool.sqrtPrice,
        lower,
        upper,
        liquidity,
      );
      const assets = pair.map((token, i) => {
        const owed = raw[i === 0 ? 10 : 11];
        const collectable = collectableAmount({
          liquidity,
          owed,
          lastInside: raw[i === 0 ? 8 : 9],
          global: pool.global[i],
          outsideLower: boundaries?.[0][i === 0 ? 2 : 3] ?? BigInt(0),
          outsideUpper: boundaries?.[1][i === 0 ? 2 : 3] ?? BigInt(0),
          tick: pool.tick,
          tickLower,
          tickUpper,
        });
        return {
          ...token,
          inLiquidity: amounts[i],
          collectable,
          // With zero stored debt, only new fee growth contributes. A nonzero
          // debt can mix principal and fees and cannot be classified here.
          collectableFees: owed === BigInt(0) ? collectable : undefined,
        };
      });
      const baseIsToken0 =
        pair[0].symbol === "WETH" || pair[0].symbol === "WBTC";
      const base = pair[baseIsToken0 ? 0 : 1];
      const quote = pair[baseIsToken0 ? 1 : 0];
      const price = (sqrtPrice: bigint) =>
        stablecoinPerToken(
          sqrtPrice,
          baseIsToken0,
          base.decimals,
          quote.decimals,
        );
      const firstPrice = price(lower);
      const secondPrice = price(upper);
      return {
        id: `${chainId}:${deployment.manager.toLowerCase()}:${tokenId}`,
        chainId,
        manager: deployment.manager,
        tokenId,
        pool: pool.address,
        fee,
        tickLower,
        tickUpper,
        liquidity,
        inRange:
          liquidity > BigInt(0) &&
          pool.tick >= tickLower &&
          pool.tick < tickUpper,
        priceLower: firstPrice < secondPrice ? firstPrice : secondPrice,
        priceUpper: firstPrice < secondPrice ? secondPrice : firstPrice,
        currentPrice: price(pool.sqrtPrice),
        assets: [assets[0], assets[1]],
      };
    }
    // Enumerate with bigint indices; never silently truncate wallets with many NFTs.
    for (let start = BigInt(0); start < totalNfts; start += BigInt(20)) {
      signal.throwIfAborted();
      const jobs: Promise<Awaited<ReturnType<typeof loadPosition>>>[] = [];
      for (
        let offset = BigInt(0);
        offset < BigInt(20) && start + offset < totalNfts;
        offset++
      )
        jobs.push(loadPosition(start + offset));
      const results = await Promise.allSettled(jobs);
      signal.throwIfAborted();
      for (const result of results) {
        if (result.status === "rejected") snapshot.failedCount++;
        else if (result.value === "unsupported") snapshot.unsupportedCount++;
        else if (result.value === "empty") snapshot.emptyCount++;
        else snapshot.positions.push(result.value);
      }
    }
    const confirmed = await run(() => client.getBlock({ blockNumber }));
    if (confirmed.hash !== block.hash) throw new Error("Snapshot reorganized.");
    signal.throwIfAborted();
    return snapshot;
  } catch {
    cancellation.throwIfAborted();
    // Never propagate provider errors/URLs or calldata into user diagnostics.
    throw new Error(
      "Could not load a consistent Uniswap v3 snapshot. Please retry.",
    );
  } finally {
    dispose();
  }
}
