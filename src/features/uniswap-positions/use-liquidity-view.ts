"use client";

import { useState, useSyncExternalStore } from "react";

export const liquidityViewStorageKey = "cheburdefi:liquidity-view:v1";
export type LiquidityView = "cards" | "table";

function createViewPreference() {
  let value: LiquidityView = "cards";
  let restored = false;
  const listeners = new Set<() => void>();
  const restore = () => {
    try {
      const saved = window.localStorage.getItem(liquidityViewStorageKey);
      value = saved === "table" ? "table" : "cards";
    } catch {
      /* Keep this tab usable when storage is blocked. */
    }
  };
  return {
    getSnapshot: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      if (!restored) {
        restored = true;
        restore();
      }
      const onStorage = (event: StorageEvent) => {
        if (event.key === liquidityViewStorageKey || event.key === null) {
          restore();
          listeners.forEach((notify) => notify());
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
    set: (next: LiquidityView) => {
      value = next;
      try {
        window.localStorage.setItem(liquidityViewStorageKey, next);
      } catch {
        /* Current tab still retains the selection. */
      }
      listeners.forEach((notify) => notify());
    },
  };
}

const serverView = (): LiquidityView => "cards";
export function useLiquidityView() {
  const [preference] = useState(createViewPreference);
  const view = useSyncExternalStore(
    preference.subscribe,
    preference.getSnapshot,
    serverView,
  );
  return [view, preference.set] as const;
}
