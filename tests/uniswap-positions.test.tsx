import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAddress } from "viem";
import { WagmiProvider } from "wagmi";
import { getPublicClient } from "wagmi/actions";

import {
  WatchWalletProvider,
  useWatchWallets,
} from "@/entities/wallet/watch-wallet-provider";
import { watchWalletStorageKey } from "@/entities/wallet/watch-wallet-store";
import { UniswapPositions } from "@/features/uniswap-positions/uniswap-positions";
import { liquidityViewStorageKey } from "@/features/uniswap-positions/use-liquidity-view";
import { priceIds } from "@/shared/config/asset-prices";
import { chainTokens } from "@/shared/config/tokens";
import { createWagmiConfig } from "@/shared/lib/web3/wagmi-config";
import { testOwner, uniswapFixture } from "./uniswap-fixture";

vi.mock("wagmi/actions", async (original) => ({
  ...(await original<typeof import("wagmi/actions")>()),
  getPublicClient: vi.fn(),
}));
vi.mock("@/shared/lib/web3/wallet-session", () => ({
  useWalletSession: () => "ready",
}));

const secondOwner = getAddress("0x2222222222222222222222222222222222222222");
let eth: ReturnType<typeof uniswapFixture>;
let arb: ReturnType<typeof uniswapFixture>;
let queryClient: QueryClient;
let failPrices: boolean;
let missingWeth: boolean;
let config: ReturnType<typeof createWagmiConfig>;

function SelectWallet() {
  const { setActiveAddress } = useWatchWallets();
  return (
    <button onClick={() => setActiveAddress(secondOwner)}>
      Select second address
    </button>
  );
}
function View() {
  return (
    <WagmiProvider config={config} reconnectOnMount={false}>
      <QueryClientProvider client={queryClient}>
        <WatchWalletProvider>
          <SelectWallet />
          <UniswapPositions />
        </WatchWalletProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(
    watchWalletStorageKey,
    JSON.stringify({
      version: 1,
      wallets: [
        { name: "Main", address: testOwner },
        { name: "Second", address: secondOwner },
      ],
      activeAddress: testOwner,
    }),
  );
  eth = uniswapFixture(1);
  arb = uniswapFixture(42161);
  config = createWagmiConfig();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  vi.mocked(getPublicClient).mockImplementation(
    (_config, parameters) =>
      (parameters?.chainId === 1 ? eth.client : arb.client) as ReturnType<
        typeof getPublicClient
      >,
  );
  failPrices = false;
  missingWeth = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      expect(url).toBe("/api/prices");
      if (failPrices) return Response.json({}, { status: 502 });
      const now = Date.now();
      return Response.json({
        source: "DefiLlama",
        quotes: Object.fromEntries(
          Object.values(priceIds)
            .filter(
              (id) =>
                !missingWeth ||
                ![priceIds.ethereumWeth, priceIds.arbitrumWeth].includes(
                  id as typeof priceIds.ethereumWeth,
                ),
            )
            .map((id) => [id, { usd: "1.00000000", updatedAt: now }]),
        ),
      });
    }),
  );
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

describe("Positions page data flow", () => {
  it("filters and searches real query results without changing portfolio totals", async () => {
    render(<View />);
    await screen.findByRole("article", { name: "Ethereum position 1" });
    await screen.findByRole("article", { name: "Arbitrum One position 1" });
    const total = screen.getByLabelText("Estimated Uniswap value").textContent;
    fireEvent.change(screen.getByLabelText("Network", { exact: true }), {
      target: { value: "1" },
    });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(
      screen.getByRole("article", { name: "Ethereum position 1" }),
    ).toBeTruthy();
    expect(screen.getByLabelText("Estimated Uniswap value").textContent).toBe(
      total,
    );
    fireEvent.change(screen.getByLabelText("Search positions"), {
      target: { value: "WETH / USDC" },
    });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Search positions"), {
      target: { value: "nonexistent-pair" },
    });
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.getByText("No matching positions")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("keeps current values independent of periods and shows truthful chart and closed-history states", async () => {
    render(<View />);
    await screen.findByRole("article", { name: "Ethereum position 1" });
    await screen.findByRole("article", { name: "Arbitrum One position 1" });
    const total = screen.getByLabelText("Total liquidity value").textContent;
    fireEvent.click(screen.getByRole("button", { name: "30D" }));
    expect(
      screen.getByRole("button", { name: "30D" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByLabelText("Total liquidity value").textContent).toBe(
      total,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Daily fees" }));
    expect(screen.getByRole("tabpanel").textContent).toContain(
      "Daily fees history unavailable",
    );
    fireEvent.keyDown(screen.getByRole("tab", { name: "Daily fees" }), {
      key: "ArrowRight",
    });
    expect(
      screen
        .getByRole("tab", { name: "Net PnL" })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toContain(
      "deposits, withdrawals and expenses",
    );
    fireEvent.change(screen.getByLabelText("Position lifecycle"), {
      target: { value: "closed" },
    });
    expect(
      screen.getByText("Closed position history is unavailable"),
    ).toBeTruthy();
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("applies a validated custom period without altering current balances", async () => {
    render(<View />);
    await screen.findByRole("article", { name: "Ethereum position 1" });
    fireEvent.click(screen.getByRole("button", { name: "Custom range" }));
    const today = new Date().toISOString().slice(0, 10);
    fireEvent.change(screen.getByLabelText("Start date (UTC)"), {
      target: { value: today },
    });
    fireEvent.change(screen.getByLabelText("End date (UTC)"), {
      target: { value: "2020-01-01" },
    });
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Apply range" })
        .disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText("End date (UTC)"), {
      target: { value: today },
    });
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Apply range" })
        .disabled,
    ).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Apply range" }));
    expect(
      screen
        .getByRole("button", { name: "Custom range" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getAllByRole("article").length).toBeGreaterThan(0);
    expect(screen.getByRole("tabpanel").textContent).toContain(
      "history unavailable",
    );
  });

  it("sorts the table, expands source details and restores its saved view", async () => {
    const raw: [...(typeof eth.state.positions)[0]] = [
      ...eth.state.positions[0],
    ];
    raw[7] *= BigInt(3);
    eth.state.positions = [raw];
    const mounted = render(<View />);
    await screen.findByRole("article", { name: "Ethereum position 1" });
    await screen.findByRole("article", { name: "Arbitrum One position 1" });
    fireEvent.click(screen.getByRole("button", { name: "Table view" }));
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("rowheader")[0].textContent).toContain(
      "Ethereum",
    );
    fireEvent.click(screen.getByRole("button", { name: "Sort by liquidity" }));
    expect(within(table).getAllByRole("rowheader")[0].textContent).toContain(
      "Arbitrum One",
    );
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Sort by fee apr" })
        .disabled,
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Details for NFT #1 on 1" }),
    );
    expect(screen.getByText(/Pool: /)).toBeTruthy();
    expect(window.localStorage.getItem(liquidityViewStorageKey)).toBe("table");
    mounted.unmount();
    render(<View />);
    await screen.findByRole("table");
    expect(
      screen
        .getByRole("button", { name: "Table view" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("keeps the view switch working when settings cannot be saved", async () => {
    render(<View />);
    await screen.findByRole("article", { name: "Ethereum position 1" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    fireEvent.click(screen.getByRole("button", { name: "Table view" }));
    expect(screen.getByRole("table")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cards view" }));
    expect(
      screen.getByRole("article", { name: "Ethereum position 1" }),
    ).toBeTruthy();
  });
  it("shows WBTC/USDC with WBTC quantities and price units instead of WETH labels", async () => {
    const raw: [...(typeof arb.state.positions)[0]] = [
      ...arb.state.positions[0],
    ];
    raw[2] = chainTokens[42161].wbtc.address;
    raw[3] = chainTokens[42161].usdc.address;
    arb.state.positions = [raw];
    render(<View />);
    const card = await screen.findByRole("article", {
      name: "Arbitrum One position 1",
    });
    expect(
      within(card).getByRole("heading", { name: "WBTC / USDC" }),
    ).toBeTruthy();
    expect(within(card).getByText("Range (USDC per WBTC)")).toBeTruthy();
    expect(
      within(card).getByText("Current pool price (USDC per WBTC)"),
    ).toBeTruthy();
    expect(
      within(card).getByText("0.00000007 WBTC + 0.000009 USDC"),
    ).toBeTruthy();
    expect(within(card).queryByText(/per WETH/)).toBeNull();
  });
  it("renders hydrated watched-address positions on both networks while disconnected", async () => {
    render(<View />);
    await screen.findByRole("article", { name: "Ethereum position 1" });
    await screen.findByRole("article", { name: "Arbitrum One position 1" });
    await waitFor(() =>
      expect(screen.queryByText("Partial estimate")).toBeNull(),
    );
    expect(screen.getByText(testOwner)).toBeTruthy();
    expect(
      screen.getByLabelText("Estimated Uniswap value").textContent,
    ).toContain("≈ $");
    act(() =>
      config.setState((state) => ({
        ...state,
        status: "disconnected",
        connections: new Map(),
        current: null,
      })),
    );
    expect(
      screen.getByRole("article", { name: "Ethereum position 1" }),
    ).toBeTruthy();
  });

  it("preserves quantities when prices are missing and marks an incomplete estimate", async () => {
    missingWeth = true;
    render(<View />);
    const card = await screen.findByRole("article", {
      name: "Ethereum position 1",
    });
    await screen.findByText("Partial estimate");
    expect(within(card).getByText(/Collectable ·/)).toBeTruthy();
    expect(
      within(card).getByText("0.000007 USDC + 0.000000000000000009 WETH"),
    ).toBeTruthy();
  });

  it("keeps the other network usable on RPC failure and recovers on refresh", async () => {
    eth.state.failFunctions.add("balanceOf");
    render(<View />);
    await screen.findByRole("article", { name: "Arbitrum One position 1" });
    await screen.findByText(/Could not load Ethereum positions/);
    eth.state.failFunctions.clear();
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>("button", {
          name: "Refresh positions and prices",
        }).disabled,
      ).toBe(false),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Refresh positions and prices" }),
    );
    await screen.findByRole("article", { name: "Ethereum position 1" });
  });

  it("retains the last consistent snapshot and quote timestamps after a failed refresh", async () => {
    render(<View />);
    await screen.findByRole("article", { name: "Ethereum position 1" });
    await waitFor(() =>
      expect(screen.queryByText("Partial estimate")).toBeNull(),
    );
    const before = screen.getByLabelText("Estimated Uniswap value").textContent;
    eth.state.failFunctions.add("balanceOf");
    failPrices = true;
    fireEvent.click(
      screen.getByRole("button", { name: "Refresh positions and prices" }),
    );
    await screen.findByText(/Previous snapshot is shown/);
    expect(screen.getByLabelText("Estimated Uniswap value").textContent).toBe(
      before,
    );
    expect(screen.getAllByText("Out of date").length).toBeGreaterThan(0);
  });

  it("does not show the previous owner's positions while switching address", async () => {
    render(<View />);
    await screen.findByRole("article", { name: "Ethereum position 1" });
    eth.state.positions = [];
    arb.state.positions = [];
    eth.state.latency = 10;
    arb.state.latency = 10;
    fireEvent.click(screen.getByText("Select second address"));
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.getByText(secondOwner)).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.getAllByText(
          "No funded positions in the supported pairs on this address.",
        ),
      ).toHaveLength(2),
    );
    expect(screen.getByLabelText("Estimated Uniswap value").textContent).toBe(
      "≈ $0.00",
    );
  });

  it("has a neutral SSR view and performs no reads without an active address", async () => {
    expect(renderToString(<View />)).toContain("Loading selected wallet");
    window.localStorage.clear();
    render(<View />);
    await screen.findByText(
      "Connect a wallet or select an address to view its positions.",
    );
    expect(eth.state.calls).toHaveLength(0);
    expect(arb.state.calls).toHaveLength(0);
  });
});
