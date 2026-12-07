import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAddress, zeroAddress } from "viem";

import {
  createWatchWalletStore,
  watchWalletStorageKey,
} from "@/entities/wallet/watch-wallet-store";

const first = getAddress("0x787bc77f1700dce0f8c1581c18a12d3153d1b150");
const second = getAddress("0x2222222222222222222222222222222222222222");
function readyStore() {
  const store = createWatchWalletStore();
  store.getState().hydrate();
  return store;
}

beforeEach(() => window.localStorage.clear());

describe("watch wallet preferences", () => {
  it("normalizes names and checksums, rejects duplicates regardless of case, and validates addresses", () => {
    const store = readyStore();
    const { addWallet } = store.getState();
    expect(addWallet("  Main  ", ` ${first.toLowerCase()} `)).toEqual({
      ok: true,
    });
    expect(store.getState().wallets).toEqual([
      { name: "Main", address: first },
    ]);
    expect(addWallet("Duplicate", first)).toMatchObject({
      ok: false,
      field: "address",
    });
    for (const address of [
      "example.eth",
      zeroAddress,
      "0x123",
      "0x787bc77F1700DCE0f8c1581c18A12d3153D1b150",
    ]) {
      expect(addWallet("Invalid", address)).toMatchObject({
        ok: false,
        field: "address",
      });
    }
    expect(addWallet(" ", second)).toMatchObject({ ok: false, field: "name" });
    expect(addWallet("x".repeat(41), second)).toMatchObject({
      ok: false,
      field: "name",
    });
    expect(store.getState().wallets).toHaveLength(1);
  });

  it("persists only public preferences and retains the chosen mode when adding more wallets", () => {
    const store = readyStore();
    store.getState().addWallet("Main", first);
    expect(store.getState().activeAddress).toBe(first);
    store.getState().setActiveAddress(null);
    store.getState().addWallet("Savings", second);
    expect(store.getState().activeAddress).toBeNull();
    store.getState().setActiveAddress(second);
    store.getState().renameWallet(second, " Vault ");
    const restored = readyStore();
    expect(restored.getState().activeAddress).toBe(second);
    expect(
      JSON.parse(window.localStorage.getItem(watchWalletStorageKey)!),
    ).toEqual({
      version: 1,
      wallets: [
        { name: "Main", address: first },
        { name: "Vault", address: second },
      ],
      activeAddress: second,
    });
  });

  it("does not leak state across provider instances or write before hydration", () => {
    const firstStore = readyStore();
    firstStore.getState().addWallet("Main", first);
    const secondStore = createWatchWalletStore();
    expect(secondStore.getState().wallets).toEqual([]);
    expect(secondStore.getState().hasHydrated).toBe(false);
    expect(secondStore.getState().addWallet("Too early", second)).toMatchObject(
      { ok: false },
    );
    expect(firstStore.getState().wallets).toHaveLength(1);
    expect(readyStore().getState().wallets).toEqual([
      { name: "Main", address: first },
    ]);
  });

  it("ignores unknown selections and falls back when an active record has been removed", () => {
    window.localStorage.setItem(
      watchWalletStorageKey,
      JSON.stringify({
        version: 1,
        wallets: [{ name: "Main", address: first }],
        activeAddress: second,
      }),
    );
    const store = readyStore();
    expect(store.getState().activeAddress).toBe(first);
    store.getState().setActiveAddress(second);
    expect(store.getState().activeAddress).toBe(first);
    store.getState().removeWallet(first);
    expect(store.getState().activeAddress).toBeNull();
  });

  it.each([
    "{broken",
    JSON.stringify({ version: 999, wallets: [], activeAddress: null }),
    JSON.stringify({
      version: 1,
      wallets: [
        { name: "Main", address: first },
        { name: "Duplicate", address: first.toLowerCase() },
      ],
      activeAddress: first,
    }),
    JSON.stringify({
      version: 1,
      wallets: [{ name: "Invalid", address: "0x123" }],
      activeAddress: null,
    }),
  ])(
    "rejects malformed or unsupported storage without overwriting it on mount",
    (raw) => {
      window.localStorage.setItem(watchWalletStorageKey, raw);
      const store = readyStore();
      expect(store.getState().storageIssue).toBe("invalid");
      expect(store.getState().wallets).toEqual([]);
      store.getState().hydrate();
      expect(window.localStorage.getItem(watchWalletStorageKey)).toBe(raw);
    },
  );

  it("keeps in-memory actions working when reading and writing storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Blocked in test");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Blocked in test");
    });
    const store = readyStore();
    expect(store.getState().storageIssue).toBe("unavailable");
    expect(store.getState().addWallet("Main", first)).toEqual({ ok: true });
    expect(store.getState().activeAddress).toBe(first);
    store.getState().renameWallet(first, "Renamed");
    expect(store.getState().wallets[0].name).toBe("Renamed");
    store.getState().removeWallet(first);
    expect(store.getState().wallets).toEqual([]);
  });
});
