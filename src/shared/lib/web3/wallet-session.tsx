"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { withTimeout } from "viem";
import {
  useConfig,
  useConnectionEffect,
  type Config,
  type Connector,
} from "wagmi";
import { getConnectors, reconnect, watchConnectors } from "wagmi/actions";

type WalletSessionStatus = "restoring" | "ready" | "unavailable";
const WalletSessionContext = createContext<WalletSessionStatus>("restoring");

function waitForConnector(config: Config, id: string, signal: AbortSignal) {
  return new Promise<Connector | undefined>((resolve) => {
    let stop = () => {};
    const finish = (connector?: Connector) => {
      clearTimeout(timer);
      stop();
      signal.removeEventListener("abort", cancel);
      resolve(connector);
    };
    const cancel = () => finish();
    // Extensions can announce after hydration. Never wait indefinitely for discovery.
    const timer = setTimeout(finish, 1_500);
    stop = watchConnectors(config, {
      onChange: (connectors) => {
        const connector = connectors.find((candidate) => candidate.id === id);
        if (connector) finish(connector);
      },
    });
    signal.addEventListener("abort", cancel, { once: true });
    const connector = getConnectors(config).find(
      (candidate) => candidate.id === id,
    );
    if (signal.aborted) finish();
    else if (connector) finish(connector);
  });
}

async function restoreLastConnection(
  config: Config,
  signal: AbortSignal,
): Promise<WalletSessionStatus> {
  try {
    const id = await config.storage?.getItem("recentConnectorId");
    if (typeof id !== "string" || !id || signal.aborted) return "ready";
    const disconnected = await config.storage?.getItem(`${id}.disconnected`);
    if (disconnected || signal.aborted) return "ready";
    const connector = await waitForConnector(config, id, signal);
    if (signal.aborted) return "ready";
    if (!connector) return "unavailable";
    // Unlike the default reconnect, only try the wallet the user last selected.
    // Wagmi checks isAuthorized and never requests new account permissions here.
    // Bound the connector's individual operations, rather than the whole reconnect:
    // a late extension reply must never commit a timed-out connection to Wagmi.
    const boundedConnector: Connector = {
      ...connector,
      isAuthorized: () =>
        withTimeout(() => connector.isAuthorized(), { timeout: 5_000 }),
      connect: async (parameters) => {
        const connection = await withTimeout(
          () => connector.connect(parameters),
          { timeout: 5_000 },
        );
        if (connection.accounts.length === 0)
          throw new Error("Wallet access is no longer available.");
        return connection;
      },
    };
    const connections = await reconnect(config, {
      connectors: [boundedConnector],
    });
    return connections.length > 0 ? "ready" : "unavailable";
  } catch {
    return "unavailable";
  }
}

export function WalletSessionProvider({ children }: { children: ReactNode }) {
  const config = useConfig();
  // Identical server and first-client markup, before touching localStorage.
  const [status, setStatus] = useState<WalletSessionStatus>("restoring");

  useConnectionEffect({ onConnect: () => setStatus("ready") });

  useEffect(() => {
    const controller = new AbortController();
    void restoreLastConnection(config, controller.signal).then((nextStatus) => {
      if (!controller.signal.aborted) setStatus(nextStatus);
    });
    return () => controller.abort();
  }, [config]);

  return <WalletSessionContext value={status}>{children}</WalletSessionContext>;
}

export function useWalletSession() {
  return useContext(WalletSessionContext);
}
