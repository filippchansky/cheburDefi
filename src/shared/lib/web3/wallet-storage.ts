import { createStorage } from "wagmi";

export function createWalletStorage() {
  // Per config: blocked browser storage still supports the current tab.
  const memory = new Map<string, string | null>();
  const key = "cheburDefi.wallet";
  let rememberedConnectorId: string | undefined;

  function rememberPreference(itemKey: string, value: string | null) {
    if (itemKey !== `${key}.recentConnectorId`) return;
    const parsed: unknown = value === null ? undefined : JSON.parse(value);
    rememberedConnectorId = typeof parsed === "string" ? parsed : undefined;
  }

  const storage = createStorage({
    key,
    storage: {
      getItem(key) {
        if (typeof window === "undefined") return null;
        let value = memory.get(key);
        if (value === undefined) {
          try {
            value = window.localStorage.getItem(key);
          } catch {
            value = null;
          }
        }
        try {
          if (value !== null) JSON.parse(value);
          rememberPreference(key, value);
          return value;
        } catch {
          // A damaged entry must not break Wagmi hydration or wallet discovery.
          return null;
        }
      },
      setItem(key, value) {
        if (typeof window === "undefined") return;
        memory.set(key, value);
        rememberPreference(key, value);
        try {
          window.localStorage.setItem(key, value);
        } catch {
          // The in-memory copy lasts only for this config instance.
        }
      },
      removeItem(key) {
        memory.set(key, null);
        rememberPreference(key, null);
        if (typeof window === "undefined") return;
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Storage may be disabled by the browser.
        }
      },
    },
  });

  return {
    storage,
    isRememberedConnector: (id: string) => id === rememberedConnectorId,
  };
}
