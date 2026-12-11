import {
  createPublicClient,
  custom,
  decodeFunctionData,
  encodeFunctionResult,
  getAddress,
  toHex,
  zeroAddress,
  type ContractFunctionReturnType,
  type Hex,
} from "viem";
import { arbitrum, mainnet } from "viem/chains";

import {
  factoryAbi,
  poolAbi,
  positionManagerAbi,
} from "@/protocols/uniswap/abi";
import { uniswapV3 } from "@/protocols/uniswap/config";
import { Q96, Q128 } from "@/protocols/uniswap/math";
import type { SupportedChainId } from "@/shared/config/chains";
import { chainTokens } from "@/shared/config/tokens";

// Test-only onchain responses. Never imported by application code.
export const testOwner = getAddress(
  "0x1111111111111111111111111111111111111111",
);
export const testPool = getAddress(
  "0x3333333333333333333333333333333333333333",
);
const blockHash = `0x${"ab".repeat(32)}`;
export type RawPosition = ContractFunctionReturnType<
  typeof positionManagerAbi,
  "view",
  "positions"
>;

export function uniswapFixture(chainId: SupportedChainId = 1) {
  const tokens = [chainTokens[chainId].weth, chainTokens[chainId].usdc].sort(
    (a, b) => a.address.toLowerCase().localeCompare(b.address.toLowerCase()),
  );
  const state = {
    positions: [
      [
        BigInt(0),
        zeroAddress,
        tokens[0].address,
        tokens[1].address,
        3000,
        -60,
        60,
        BigInt("1000000000000"),
        Q128,
        Q128,
        BigInt(7),
        BigInt(9),
      ] as RawPosition,
    ],
    failFunctions: new Set<string>(),
    failIds: new Set<bigint>(),
    chainResponse: chainId as number,
    reorg: false,
    malformedPool: false,
    tick: 0,
    sqrtPrice: Q96,
    global: Q128,
    initialized: true,
    hangFunction: "",
    timestamp: Math.floor(Date.now() / 1000),
    calls: [] as {
      method: string;
      functionName?: string;
      args?: readonly unknown[];
      block?: string;
    }[],
    active: 0,
    maxActive: 0,
    latency: 0,
  };
  const request = async ({
    method,
    params,
  }: {
    method: string;
    params?: unknown;
  }): Promise<unknown> => {
    state.active++;
    state.maxActive = Math.max(state.maxActive, state.active);
    try {
      if (state.latency)
        await new Promise((resolve) => setTimeout(resolve, state.latency));
      if (method === "eth_chainId") {
        state.calls.push({ method });
        return toHex(state.chainResponse);
      }
      if (method === "eth_getBlockByNumber") {
        const [tag] = params as [string];
        state.calls.push({ method, block: tag });
        return {
          number: "0x64",
          timestamp: toHex(state.timestamp),
          hash:
            state.reorg && tag !== "latest"
              ? `0x${"cd".repeat(32)}`
              : blockHash,
          transactions: [],
          gasLimit: "0x1",
          gasUsed: "0x0",
        };
      }
      if (method !== "eth_call") throw new Error(`Unexpected RPC ${method}`);
      const [call, block] = params as [{ to: string; data: Hex }, string];
      const abi =
        call.to.toLowerCase() === uniswapV3[chainId].manager.toLowerCase()
          ? positionManagerAbi
          : call.to.toLowerCase() === uniswapV3[chainId].factory.toLowerCase()
            ? factoryAbi
            : poolAbi;
      const decoded = decodeFunctionData({ abi, data: call.data });
      const { functionName, args } = decoded;
      state.calls.push({ method, functionName, args, block });
      if (state.hangFunction === functionName) return new Promise(() => {});
      if (state.failFunctions.has(functionName))
        throw new Error("Private RPC diagnostic https://rpc.invalid/secret");
      let result: unknown;
      switch (functionName) {
        case "balanceOf":
          result = BigInt(state.positions.length);
          break;
        case "tokenOfOwnerByIndex":
          result = (args![1] as bigint) + BigInt(1);
          break;
        case "positions": {
          const id = args![0] as bigint;
          if (state.failIds.has(id)) throw new Error("Position unavailable");
          result = state.positions[Number(id - BigInt(1))];
          break;
        }
        case "getPool":
          result = testPool;
          break;
        case "token0":
          result = state.malformedPool ? zeroAddress : state.positions[0][2];
          break;
        case "token1":
          result = state.positions[0][3];
          break;
        case "fee":
          result = 3000;
          break;
        case "slot0":
          result = [state.sqrtPrice, state.tick, 0, 1, 1, 0, true];
          break;
        case "feeGrowthGlobal0X128":
        case "feeGrowthGlobal1X128":
          result = state.global;
          break;
        case "ticks":
          result = [
            BigInt(1),
            BigInt(0),
            BigInt(0),
            BigInt(0),
            BigInt(0),
            BigInt(0),
            0,
            state.initialized,
          ];
          break;
        default:
          throw new Error(`Unexpected contract read ${functionName}`);
      }
      // The fixture encodes heterogeneous results; the production decoder validates ABI shape.
      return encodeFunctionResult({ abi, functionName, result } as Parameters<
        typeof encodeFunctionResult
      >[0]);
    } finally {
      state.active--;
    }
  };
  const client = createPublicClient({
    chain: chainId === 1 ? mainnet : arbitrum,
    transport: custom({ request }, { retryCount: 0 }),
  });
  return { client, state, tokens };
}
