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
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAddress, parseEther, UserRejectedRequestError } from "viem";
import { WagmiProvider } from "wagmi";

import { WalletBalance } from "@/entities/wallet/wallet-balance";
import { WatchWalletProvider } from "@/entities/wallet/watch-wallet-provider";
import { watchWalletStorageKey } from "@/entities/wallet/watch-wallet-store";
import { ManageWallets } from "@/features/manage-wallets/manage-wallets";
import { WalletConnection } from "@/features/wallet-connection/wallet-connection";
import { createWagmiConfig } from "@/shared/lib/web3/wagmi-config";
import { WalletSessionProvider } from "@/shared/lib/web3/wallet-session";

// Test-only endpoints and balances; no test provider is bundled in the application.
vi.mock("@/shared/config/env", () => ({
  env: { NEXT_PUBLIC_ARBITRUM_RPC_URL: "https://arbitrum.test" },
}));

const firstAddress = getAddress("0x1111111111111111111111111111111111111111");
const secondAddress = getAddress("0x2222222222222222222222222222222222222222");
type Listener = (...args: unknown[]) => void;

class BrowserWallet {
  accounts = [firstAddress];
  rejectConnection = false;
  waitForApproval?: Promise<void>;
  waitForAccounts?: Promise<void>;
  revokeSupported = true;
  failAccounts = false;
  listeners = new Map<string, Set<Listener>>();

  request = vi.fn(async ({ method }: { method: string }) => {
    if (
      method === "wallet_requestPermissions" ||
      method === "eth_requestAccounts"
    ) {
      await this.waitForApproval;
      if (this.rejectConnection)
        throw new UserRejectedRequestError(new Error("Rejected in test"));
      return method === "eth_requestAccounts"
        ? this.accounts
        : [
            {
              parentCapability: "eth_accounts",
              caveats: [
                { type: "restrictReturnedAccounts", value: this.accounts },
              ],
            },
          ];
    }
    if (method === "eth_accounts") {
      await this.waitForAccounts;
      if (this.failAccounts) throw new Error("Wallet unavailable in test");
      return this.accounts;
    }
    // Deliberately connected to Ethereum: the displayed balance must still use Arbitrum.
    if (method === "eth_chainId") return "0x1";
    if (method === "wallet_revokePermissions") {
      if (!this.revokeSupported) throw new Error("Unsupported in test");
      return null;
    }
    throw new Error(`Unexpected wallet method: ${method}`);
  });

  on(event: string, listener: Listener) {
    const listeners = this.listeners.get(event) ?? new Set<Listener>();
    listeners.add(listener);
    this.listeners.set(event, listeners);
  }

  removeListener(event: string, listener: Listener) {
    this.listeners.get(event)?.delete(listener);
  }

  emit(event: string, value: unknown) {
    this.listeners.get(event)?.forEach((listener) => listener(value));
  }
}

let config: ReturnType<typeof createWagmiConfig>;
let queryClient: QueryClient;
let wallet: BrowserWallet;
let otherWallet: BrowserWallet | undefined;
let announce: () => void;
let rpcFails: boolean;
let delaySecondAddress: boolean;
let releaseSecondAddress: (() => void) | undefined;
let rpcFetch: ReturnType<typeof vi.fn>;

function walletTree(manage = false) {
  return (
    <WagmiProvider config={config} reconnectOnMount={false}>
      <QueryClientProvider client={queryClient}>
        <WalletSessionProvider>
          <WatchWalletProvider>
            <WalletConnection />
            {manage && <ManageWallets />}
            <WalletBalance />
          </WatchWalletProvider>
        </WalletSessionProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

function renderWallet({
  discovered = true,
  strict = false,
  manage = false,
} = {}) {
  if (discovered) window.addEventListener("eip6963:requestProvider", announce);
  config = createWagmiConfig();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    strict ? <StrictMode>{walletTree(manage)}</StrictMode> : walletTree(manage),
  );
}

function unmountWallet() {
  cleanup();
  config?._internal.mipd?.destroy();
  queryClient?.clear();
  wallet.listeners.clear();
  otherWallet?.listeners.clear();
  window.removeEventListener("eip6963:requestProvider", announce);
}

function reloadWallet(options?: { discovered?: boolean; strict?: boolean }) {
  unmountWallet();
  return renderWallet(options);
}

async function chooseWallet() {
  fireEvent.click(
    await screen.findByRole("button", { name: "Connect wallet" }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Test Wallet" }));
}

async function connectWallet() {
  await chooseWallet();
  await screen.findByRole("button", { name: "Manage connected wallet" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

beforeEach(() => {
  window.localStorage.clear();
  wallet = new BrowserWallet();
  otherWallet = undefined;
  rpcFails = false;
  delaySecondAddress = false;
  releaseSecondAddress = undefined;
  announce = () => {
    window.dispatchEvent(
      new CustomEvent("eip6963:announceProvider", {
        detail: {
          info: {
            uuid: "f1e8c952-1887-4a46-82dc-e8c2ed709e71",
            name: "Test Wallet",
            icon: "data:image/svg+xml,<svg/>",
            rdns: "test.wallet",
          },
          provider: wallet,
        },
      }),
    );
    if (otherWallet)
      window.dispatchEvent(
        new CustomEvent("eip6963:announceProvider", {
          detail: {
            info: {
              uuid: "c4ea86db-d2e9-476e-a489-bf7d1ce5a510",
              name: "Other Wallet",
              icon: "data:image/svg+xml,<svg/>",
              rdns: "test.other",
            },
            provider: otherWallet,
          },
        }),
      );
  };

  rpcFetch = vi.fn(async (_input: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as {
      id: number;
      method: string;
      params: string[];
    };
    if (body.method !== "eth_getBalance")
      throw new Error(`Unexpected RPC method: ${body.method}`);
    const second = body.params[0].toLowerCase() === secondAddress.toLowerCase();
    if (second && delaySecondAddress)
      await new Promise<void>((resolve) => {
        releaseSecondAddress = resolve;
      });
    return Response.json({
      jsonrpc: "2.0",
      id: body.id,
      ...(rpcFails
        ? { error: { code: -32602, message: "Test RPC failure" } }
        : {
            result: `0x${(second ? BigInt(0) : parseEther("1.25")).toString(16)}`,
          }),
    });
  });
  vi.stubGlobal("fetch", rpcFetch);
});

afterEach(() => {
  unmountWallet();
  vi.useRealTimers();
});

describe("wallet connection and Arbitrum balance", () => {
  it("does not ask for accounts or fetch balances before a user connects", async () => {
    renderWallet();
    await screen.findByRole("heading", { name: "Connect your wallet" });
    expect(wallet.request).not.toHaveBeenCalled();
    expect(rpcFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Connect wallet" }));
    await screen.findByRole("button", { name: "Test Wallet" });
    expect(wallet.request).not.toHaveBeenCalled();
  });

  it("explains when there are no discoverable extensions", async () => {
    renderWallet({ discovered: false });
    await screen.findByRole("heading", { name: "Connect your wallet" });
    fireEvent.click(screen.getByRole("button", { name: "Connect wallet" }));
    await screen.findByText(/No browser wallets detected/);
    expect(rpcFetch).not.toHaveBeenCalled();
  });

  it("reads ETH from the configured Arbitrum RPC even when the wallet is on Ethereum", async () => {
    renderWallet();
    await connectWallet();
    await waitFor(
      () => {
        const state = queryClient.getQueryCache().getAll()[0]?.state;
        if (state?.error) throw state.error;
        expect(state?.status).toBe("success");
      },
      { timeout: 3000 },
    );
    await screen.findByText("1.25", { exact: false });
    expect(
      rpcFetch.mock.calls.every(
        ([url]) => String(url) === "https://arbitrum.test/",
      ),
    ).toBe(true);
    expect(
      wallet.request.mock.calls.some(
        ([request]) => request.method === "wallet_switchEthereumChain",
      ),
    ).toBe(false);
    expect(
      wallet.request.mock.calls.some(
        ([request]) => request.method === "eth_getBalance",
      ),
    ).toBe(false);
  });

  it("handles rejected connection without starting a balance request", async () => {
    wallet.rejectConnection = true;
    renderWallet();
    await chooseWallet();
    await screen.findByText(/Connection cancelled/);
    expect(
      screen.queryByRole("button", { name: "Manage connected wallet" }),
    ).toBeNull();
    expect(rpcFetch).not.toHaveBeenCalled();
  });

  it("blocks duplicate connection attempts while approval is pending", async () => {
    let approve: (() => void) | undefined;
    wallet.waitForApproval = new Promise<void>((resolve) => {
      approve = resolve;
    });
    renderWallet();
    await chooseWallet();
    const choice = screen.getByRole("button", {
      name: "Test Wallet",
    }) as HTMLButtonElement;
    await waitFor(() => expect(choice.disabled).toBe(true));
    fireEvent.click(choice);
    expect(
      wallet.request.mock.calls.filter(
        ([request]) => request.method === "wallet_requestPermissions",
      ),
    ).toHaveLength(1);
    await act(async () => approve?.());
    await screen.findByRole("button", { name: "Manage connected wallet" });
  });

  it("hides the previous balance on account change and displays a real zero balance", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    delaySecondAddress = true;
    act(() => {
      wallet.accounts = [secondAddress];
      wallet.emit("accountsChanged", [secondAddress]);
    });
    await screen.findByText(secondAddress);
    expect(screen.queryByText("1.25", { exact: false })).toBeNull();
    await screen.findByText("Loading balance…");
    await waitFor(() => expect(releaseSecondAddress).toBeTypeOf("function"));
    await act(async () => releaseSecondAddress?.());
    await screen.findByText("0", { exact: true });
    expect(screen.queryByText(/Could not load balance/)).toBeNull();
  });

  it("retains the last good balance after a failed refresh and recovers on retry", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    rpcFails = true;
    fireEvent.click(screen.getByRole("button", { name: "Refresh balance" }));
    await screen.findByText(/The displayed balance may be out of date/);
    expect(screen.getByText("1.25", { exact: false })).toBeDefined();
    rpcFails = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("shows a first-load RPC failure without inventing a zero balance", async () => {
    rpcFails = true;
    renderWallet();
    await connectWallet();
    await screen.findByText(/Could not load balance/);
    expect(screen.getByLabelText("Balance unavailable")).toBeDefined();
    expect(screen.queryByText("0", { exact: true })).toBeNull();
  });

  it("returns to the empty state after disconnecting", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    fireEvent.click(
      screen.getByRole("button", { name: "Manage connected wallet" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    await screen.findByRole("heading", { name: "Connect your wallet" });
    expect(screen.queryByText("1.25", { exact: false })).toBeNull();
  });

  it("restores only the last selected wallet after reload without another permission prompt", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    wallet.request.mockClear();
    otherWallet = new BrowserWallet();
    reloadWallet();
    await screen.findByRole("button", { name: "Manage connected wallet" });
    await screen.findByText("1.25", { exact: false });
    expect(config.state.connections.size).toBe(1);
    expect(otherWallet.request).not.toHaveBeenCalled();
    expect(
      wallet.request.mock.calls.every(([request]) =>
        ["eth_accounts", "eth_chainId"].includes(request.method),
      ),
    ).toBe(true);
  });

  it("keeps balances hidden until the extension confirms the restored account", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    let unlock: (() => void) | undefined;
    wallet.waitForAccounts = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    rpcFetch.mockClear();
    reloadWallet();
    await screen.findByText("Restoring wallet connection…");
    expect(
      (
        screen.getByRole("button", {
          name: "Restoring wallet connection",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(screen.queryByText(firstAddress)).toBeNull();
    expect(rpcFetch).not.toHaveBeenCalled();
    await act(async () => unlock?.());
    await screen.findByRole("button", { name: "Manage connected wallet" });
    await screen.findByText("1.25", { exact: false });
  });

  it("remembers Disconnect even when the extension cannot revoke permissions", async () => {
    wallet.revokeSupported = false;
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    fireEvent.click(
      screen.getByRole("button", { name: "Manage connected wallet" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    await screen.findByRole("heading", { name: "Connect your wallet" });
    await waitFor(() =>
      expect(
        window.localStorage.getItem("cheburDefi.wallet.recentConnectorId"),
      ).toBeNull(),
    );
    wallet.request.mockClear();
    rpcFetch.mockClear();
    reloadWallet();
    await screen.findByRole("heading", { name: "Connect your wallet" });
    expect(wallet.request).not.toHaveBeenCalled();
    expect(rpcFetch).not.toHaveBeenCalled();
    // Account-change events must not undo the explicit app-level disconnect.
    await act(async () => wallet.emit("accountsChanged", [secondAddress]));
    expect(
      screen.queryByRole("button", { name: "Manage connected wallet" }),
    ).toBeNull();
    expect(rpcFetch).not.toHaveBeenCalled();
  });

  it("returns to the empty state when permissions are revoked in the extension", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    await act(async () => {
      wallet.accounts = [];
      wallet.emit("accountsChanged", []);
    });
    await screen.findByRole("heading", { name: "Connect your wallet" });
    expect(screen.queryByText("1.25", { exact: false })).toBeNull();
    reloadWallet();
    await screen.findByRole("heading", { name: "Connect your wallet" });
    expect(
      screen.queryByRole("button", { name: "Manage connected wallet" }),
    ).toBeNull();
  });

  it("finishes restoration when the previously used extension is missing", async () => {
    renderWallet();
    await connectWallet();
    reloadWallet({ discovered: false });
    await screen.findByText(
      /Your previous wallet could not be restored/,
      {},
      { timeout: 2500 },
    );
    expect(
      screen.queryByRole("button", { name: "Manage connected wallet" }),
    ).toBeNull();
  });

  it("waits for a late extension announcement during restoration", async () => {
    renderWallet();
    await connectWallet();
    reloadWallet({ discovered: false });
    await screen.findByText("Restoring wallet connection…");
    await act(async () => announce());
    await screen.findByRole("button", { name: "Manage connected wallet" });
  });

  it("does not crash on corrupted stored metadata", async () => {
    window.localStorage.setItem("cheburDefi.wallet.store", "{broken");
    window.localStorage.setItem(
      "cheburDefi.wallet.recentConnectorId",
      "{broken",
    );
    renderWallet();
    await screen.findByRole("heading", { name: "Connect your wallet" });
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
  });

  it("still connects and disconnects when browser storage is blocked", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("Storage blocked");
    });
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    fireEvent.click(
      screen.getByRole("button", { name: "Manage connected wallet" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    await screen.findByRole("heading", { name: "Connect your wallet" });
  });

  it("stops waiting for an unresponsive wallet and ignores its late authorization reply", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    let reply: (() => void) | undefined;
    wallet.waitForAccounts = new Promise<void>((resolve) => {
      reply = resolve;
    });
    rpcFetch.mockClear();
    vi.useFakeTimers();
    reloadWallet();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_100);
    });
    expect(
      screen.getByText(/Your previous wallet could not be restored/),
    ).toBeDefined();
    expect(
      screen.queryByRole("button", { name: "Manage connected wallet" }),
    ).toBeNull();
    await act(async () => {
      reply?.();
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(
      screen.queryByRole("button", { name: "Manage connected wallet" }),
    ).toBeNull();
    expect(rpcFetch).not.toHaveBeenCalled();
  });

  it("renders a neutral SSR loading state and hydrates without exposing a stored address", async () => {
    window.localStorage.setItem(
      "cheburDefi.wallet.recentConnectorId",
      JSON.stringify("test.wallet"),
    );
    window.addEventListener("eip6963:requestProvider", announce);
    config = createWagmiConfig();
    queryClient = new QueryClient();
    const markup = renderToString(walletTree());
    expect(markup).toContain("Loading saved wallets");
    expect(markup).not.toContain(firstAddress);
    expect(rpcFetch).not.toHaveBeenCalled();
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = markup;
    const consoleError = vi.spyOn(console, "error");
    render(walletTree(), { container, hydrate: true });
    await screen.findByRole("button", { name: "Manage connected wallet" });
    await screen.findByText("1.25", { exact: false });
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("restores once under React StrictMode", async () => {
    renderWallet({ strict: true });
    await connectWallet();
    wallet.request.mockClear();
    reloadWallet({ strict: true });
    await screen.findByRole("button", { name: "Manage connected wallet" });
    await screen.findByText("1.25", { exact: false });
    expect(
      wallet.request.mock.calls.filter(
        ([request]) => request.method === "eth_chainId",
      ),
    ).toHaveLength(1);
    expect(config.state.connections.size).toBe(1);
  });

  it("does not overwrite a new manual connection with a late timed-out reconnect result", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    const request = wallet.request.getMockImplementation()!;
    let reads = 0;
    let reply: (() => void) | undefined;
    const lateReply = new Promise<void>((resolve) => {
      reply = resolve;
    });
    wallet.request.mockImplementation(async (parameters) => {
      // Authorization succeeds; the subsequent passive connect is unresponsive.
      if (parameters.method === "eth_accounts" && ++reads === 2) {
        await lateReply;
        return [firstAddress];
      }
      return request(parameters);
    });
    vi.useFakeTimers();
    reloadWallet();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_100);
    });
    expect(
      screen.getByText(/Your previous wallet could not be restored/),
    ).toBeDefined();
    vi.useRealTimers();
    wallet.accounts = [secondAddress];
    await connectWallet();
    await screen.findByText(secondAddress);
    await screen.findByText("0", { exact: true });
    await act(async () => reply?.());
    expect(screen.getByText(secondAddress)).toBeDefined();
    expect(screen.queryByText(firstAddress)).toBeNull();
    expect(screen.getByText("0", { exact: true })).toBeDefined();
  });

  it("keeps the selected wallet when another extension emits an unsolicited connection", async () => {
    otherWallet = new BrowserWallet();
    otherWallet.accounts = [secondAddress];
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    rpcFetch.mockClear();
    await act(async () =>
      otherWallet?.emit("accountsChanged", [secondAddress]),
    );
    expect(screen.getByText(firstAddress)).toBeDefined();
    expect(screen.queryByText(secondAddress)).toBeNull();
    expect(screen.getByText("1.25", { exact: false })).toBeDefined();
    expect(config.state.connections.size).toBe(1);
    expect(rpcFetch).not.toHaveBeenCalled();
  });

  it("does not mark the wallet connected when access is revoked during restoration", async () => {
    renderWallet();
    await connectWallet();
    await screen.findByText("1.25", { exact: false });
    const request = wallet.request.getMockImplementation()!;
    let reads = 0;
    wallet.request.mockImplementation(async (parameters) => {
      if (parameters.method === "eth_accounts" && ++reads === 2) return [];
      return request(parameters);
    });
    rpcFetch.mockClear();
    reloadWallet();
    await screen.findByText(/Your previous wallet could not be restored/);
    expect(config.state.status).toBe("disconnected");
    expect(
      screen.queryByRole("button", { name: "Manage connected wallet" }),
    ).toBeNull();
    expect(rpcFetch).not.toHaveBeenCalled();
  });
});

async function addWatchedWallet(name: string, address: string) {
  fireEvent.change(await screen.findByLabelText("Name"), {
    target: { value: name },
  });
  fireEvent.change(screen.getByLabelText("Public address"), {
    target: { value: address },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
}

describe("watched wallets", () => {
  it("validates input and reads the first watched address without requesting wallet access", async () => {
    renderWallet({ manage: true });
    await addWatchedWallet("", firstAddress);
    expect(screen.getByRole("alert").textContent).toBe("Enter a name.");
    await addWatchedWallet("Main", "not an address");
    expect(screen.getByRole("alert").textContent).toContain(
      "valid EVM address",
    );
    expect(rpcFetch).not.toHaveBeenCalled();
    await addWatchedWallet("Main", firstAddress);
    await screen.findByText("1.25", { exact: false });
    expect(
      screen.getByRole("heading", { level: 2, name: "Main" }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Main is active" }),
    ).toBeDefined();
    expect(wallet.request).not.toHaveBeenCalled();
  });

  it("switches active addresses without displaying the previous balance while loading", async () => {
    renderWallet({ manage: true });
    await addWatchedWallet("Main", firstAddress);
    await screen.findByText("1.25", { exact: false });
    await addWatchedWallet("Savings", secondAddress);
    expect(
      screen.getByRole("heading", { level: 2, name: "Main" }),
    ).toBeDefined();
    delaySecondAddress = true;
    fireEvent.click(screen.getByRole("button", { name: "Set Savings active" }));
    await screen.findByText("Loading balance…");
    expect(screen.queryByText("1.25", { exact: false })).toBeNull();
    await waitFor(() => expect(releaseSecondAddress).toBeTypeOf("function"));
    await act(async () => releaseSecondAddress?.());
    await screen.findByText("0", { exact: true });
    expect(
      screen.getByRole("heading", { level: 2, name: "Savings" }),
    ).toBeDefined();
  });

  it("renames, cancels removal and then removes the active wallet with a deterministic fallback", async () => {
    renderWallet({ manage: true });
    await addWatchedWallet("Main", firstAddress);
    await addWatchedWallet("Savings", secondAddress);
    fireEvent.click(screen.getByRole("button", { name: "Rename Main" }));
    fireEvent.change(screen.getByLabelText("Wallet name"), {
      target: { value: "Treasury" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    await screen.findByRole("button", { name: "Treasury is active" });
    fireEvent.click(screen.getByRole("button", { name: "Remove Treasury" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );
    expect(
      screen.getByRole("button", { name: "Treasury is active" }),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Remove Treasury" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Remove wallet",
      }),
    );
    await screen.findByRole("button", { name: "Savings is active" });
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Watch list (1)" }),
      ),
    );
    expect(screen.queryByRole("heading", { name: "Treasury" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove Savings" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Remove wallet",
      }),
    );
    await screen.findByText("No watched wallets yet");
    await screen.findByRole("heading", { name: "Connect your wallet" });
  });

  it("restores names and the active address after reload and hydrates without a mismatch", async () => {
    renderWallet({ manage: true, strict: true });
    await addWatchedWallet("Main", firstAddress);
    await addWatchedWallet("Savings", secondAddress);
    fireEvent.click(screen.getByRole("button", { name: "Set Savings active" }));
    unmountWallet();
    config = createWagmiConfig();
    queryClient = new QueryClient();
    const markup = renderToString(walletTree(true));
    expect(markup).not.toContain(secondAddress);
    expect(markup).toContain("Loading saved wallets");
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = markup;
    const consoleError = vi.spyOn(console, "error");
    render(walletTree(true), { container, hydrate: true });
    await screen.findByRole("button", { name: "Savings is active" });
    await screen.findByText("0", { exact: true });
    expect(
      screen.getByRole("button", { name: "Set Main active" }),
    ).toBeDefined();
    expect(consoleError).not.toHaveBeenCalled();
    expect(wallet.request).not.toHaveBeenCalled();
  });

  it("keeps a watched address active across extension account changes and Disconnect", async () => {
    renderWallet({ manage: true });
    await connectWallet();
    await addWatchedWallet("Savings", secondAddress);
    await screen.findByText("0", { exact: true });
    await act(async () => wallet.emit("accountsChanged", [secondAddress]));
    await act(async () => wallet.emit("accountsChanged", [firstAddress]));
    fireEvent.click(
      screen.getByRole("button", { name: "Manage connected wallet" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(
      screen.getByRole("heading", { level: 2, name: "Savings" }),
    ).toBeDefined();
    expect(screen.getByText("0", { exact: true })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Savings is active" }),
    ).toBeDefined();
  });

  it("allows explicit selection of the connected wallet and preserves that mode on reload", async () => {
    renderWallet({ manage: true });
    await connectWallet();
    await addWatchedWallet("Savings", secondAddress);
    await screen.findByText("0", { exact: true });
    fireEvent.click(
      screen.getByRole("button", { name: "Use connected wallet" }),
    );
    await screen.findByRole("heading", { level: 2, name: "Connected wallet" });
    await screen.findByText("1.25", { exact: false });
    reloadWallet();
    await screen.findByRole("heading", { level: 2, name: "Connected wallet" });
    await screen.findByText("1.25", { exact: false });
  });

  it("warns about corrupt saved wallets and blocked persistence while remaining usable", async () => {
    window.localStorage.setItem(watchWalletStorageKey, "{broken");
    renderWallet({ manage: true });
    await screen.findByText(/Saved wallets could not be read/);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Blocked in test");
    });
    await addWatchedWallet("Main", firstAddress);
    await screen.findByText(/Browser storage is unavailable/);
    await screen.findByText("1.25", { exact: false });
    expect(
      screen.getByRole("button", { name: "Main is active" }),
    ).toBeDefined();
  });
});
