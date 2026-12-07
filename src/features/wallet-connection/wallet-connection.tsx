"use client";

import { ChevronDown, LoaderCircle, LogOut, Wallet } from "lucide-react";
import { useState } from "react";
import { ResourceUnavailableRpcError, UserRejectedRequestError } from "viem";
import {
  useConfig,
  useConnect,
  useConnection,
  useConnectors,
  useDisconnect,
} from "wagmi";

import { CopyAddressButton } from "@/entities/wallet/copy-address-button";
import { formatAddress } from "@/entities/wallet/format-address";
import { useWalletSession } from "@/shared/lib/web3/wallet-session";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";

export function WalletConnection() {
  const [open, setOpen] = useState(false);
  const config = useConfig();
  const session = useWalletSession();
  const restoring = session === "restoring";
  const connection = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const pending =
    restoring ||
    connect.isPending ||
    connection.isConnecting ||
    connection.isReconnecting ||
    disconnect.isPending;
  const connected = !restoring && connection.status === "connected";

  async function disconnectWallet() {
    try {
      await disconnect.mutateAsync({});
      // Do not fall back to another authorized extension on the next visit.
      await config.storage?.removeItem("recentConnectorId");
      setOpen(false);
    } catch {
      // Mutation errors are displayed below; keep the dialog available for retry.
    }
  }

  function changeOpen(nextOpen: boolean) {
    setOpen(nextOpen);
    // Closing a dialog cannot cancel a request already open in the extension.
    if (!pending) {
      connect.reset();
      disconnect.reset();
    }
  }

  const connectError =
    connect.error instanceof UserRejectedRequestError
      ? "Connection cancelled. You can choose a wallet and try again."
      : connect.error instanceof ResourceUnavailableRpcError
        ? "A wallet request is already open. Check your browser extension."
        : "Could not connect. Open your wallet, unlock it and try again.";

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={connected ? "ghost" : "default"}
          disabled={restoring}
          aria-label={
            restoring
              ? "Restoring wallet connection"
              : connected
                ? "Manage connected wallet"
                : "Connect wallet"
          }
        >
          {pending ? (
            <LoaderCircle
              className="motion-safe:animate-spin"
              aria-hidden="true"
            />
          ) : (
            <Wallet aria-hidden="true" />
          )}
          {connected && connection.address ? (
            <>
              <span className="font-mono text-xs">
                {formatAddress(connection.address)}
              </span>
              <ChevronDown aria-hidden="true" />
            </>
          ) : (
            <>
              <span className="sm:hidden">
                {restoring ? "Restoring…" : pending ? "Connecting…" : "Connect"}
              </span>
              <span className="hidden sm:inline">
                {restoring
                  ? "Restoring connection…"
                  : pending
                    ? "Connecting…"
                    : "Connect wallet"}
              </span>
            </>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {connected && connection.address ? (
          <>
            <div>
              <DialogTitle>Connected wallet</DialogTitle>
              <DialogDescription>
                {connection.connector?.name} · Read-only access
              </DialogDescription>
            </div>
            <div className="space-y-3" key={connection.address}>
              <p className="select-all break-all font-mono text-sm leading-6">
                {connection.address}
              </p>
              <CopyAddressButton address={connection.address} />
            </div>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={disconnectWallet}
            >
              {disconnect.isPending ? (
                <LoaderCircle
                  className="motion-safe:animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <LogOut aria-hidden="true" />
              )}
              Disconnect
            </Button>
            {disconnect.isError && (
              <p role="alert" className="text-sm text-destructive">
                Could not disconnect. Please try again.
              </p>
            )}
          </>
        ) : (
          <>
            <div>
              <DialogTitle>Connect wallet</DialogTitle>
              <DialogDescription>
                Choose a browser wallet to view your balance. No signatures or
                transactions are requested.
              </DialogDescription>
            </div>
            {connectors.length > 0 ? (
              <div className="grid gap-2">
                {connectors.map((connector) => (
                  <Button
                    type="button"
                    variant="ghost"
                    key={connector.uid}
                    className="h-auto min-h-12 justify-start whitespace-normal border border-border px-4 py-3 text-left"
                    disabled={pending}
                    onClick={() => {
                      // Omitting chainId avoids asking the extension to switch networks.
                      connect.mutate(
                        { connector },
                        { onSuccess: () => setOpen(false) },
                      );
                    }}
                  >
                    <Wallet aria-hidden="true" />
                    <span className="min-w-0 wrap-break-word">
                      {connector.name}
                    </span>
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-sm leading-6 text-muted-foreground">
                No browser wallets detected. Enable your wallet extension,
                unlock it and reopen this dialog.
              </p>
            )}
            {pending && (
              <p
                role="status"
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <LoaderCircle
                  className="size-4 shrink-0 motion-safe:animate-spin"
                  aria-hidden="true"
                />
                Confirm the connection in your wallet.
              </p>
            )}
            {connect.isError && (
              <p role="alert" className="text-sm leading-6 text-destructive">
                {connectError}
              </p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
