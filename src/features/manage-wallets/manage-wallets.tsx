"use client";

import { Check, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useConnection } from "wagmi";

import { useWatchWallets } from "@/entities/wallet/watch-wallet-provider";
import type { WatchWallet } from "@/entities/wallet/watch-wallet-store";
import { useWalletSession } from "@/shared/lib/web3/wallet-session";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

export function ManageWallets() {
  const { wallets, activeAddress, hasHydrated, storageIssue } =
    useWatchWallets();
  const [notice, setNotice] = useState("");
  const listHeading = useRef<HTMLHeadingElement>(null);

  if (!hasHydrated)
    return (
      <p role="status" className="mt-8 text-sm text-muted-foreground">
        Loading saved wallets…
      </p>
    );

  return (
    <div className="mt-8 space-y-6">
      {storageIssue && (
        <p
          role="alert"
          className="rounded-lg border border-border bg-card p-4 text-sm leading-6 text-muted-foreground"
        >
          {storageIssue === "unavailable"
            ? "Browser storage is unavailable. Changes work in this tab but will not survive a reload."
            : "Saved wallets could not be read. The list has been reset in this tab; your next change will replace the damaged data."}
        </p>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <AddWalletForm
            onAdded={(name) => setNotice(`${name} added to your watch list.`)}
          />
          <ConnectedWalletChoice />
        </div>
        <section
          className="min-w-0 rounded-lg border border-border bg-card p-5 sm:p-6"
          aria-labelledby="watch-list-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              ref={listHeading}
              tabIndex={-1}
              id="watch-list-heading"
              className="rounded-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Watch list{" "}
              <span className="ml-1 text-sm text-muted-foreground">
                ({wallets.length})
              </span>
            </h2>
            <span className="text-xs text-muted-foreground">
              Active wallet is used on Overview and Positions
            </span>
          </div>
          {wallets.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <Eye
                className="mb-4 size-6 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="text-sm font-medium">No watched wallets yet</p>
              <p className="mt-2 max-w-xs text-sm leading-6 text-muted-foreground">
                Add a public address to view its balance. No wallet connection
                or signature is needed.
              </p>
            </div>
          ) : (
            <ul className="mt-5 divide-y divide-border">
              {wallets.map((wallet) => (
                <WalletRow
                  key={wallet.address}
                  wallet={wallet}
                  active={activeAddress === wallet.address}
                  onNotice={setNotice}
                  onRemovedFocus={() => listHeading.current?.focus()}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {notice}
      </p>
      <p className="text-xs leading-5 text-muted-foreground">
        Names, public addresses and your selection are saved only in this
        browser. They do not sync across devices.
      </p>
    </div>
  );
}

function AddWalletForm({ onAdded }: { onAdded: (name: string) => void }) {
  const { addWallet } = useWatchWallets();
  const id = useId();
  const [error, setError] = useState<{ field: string; message: string } | null>(
    null,
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "");
    const result = addWallet(name, String(data.get("address") ?? ""));
    if (!result.ok) {
      setError(result);
      return;
    }
    setError(null);
    form.reset();
    onAdded(name.trim());
  }

  return (
    <section
      className="rounded-lg border border-border bg-card p-5 sm:p-6"
      aria-labelledby={`${id}-heading`}
    >
      <h2 id={`${id}-heading`} className="font-medium">
        Add a wallet
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Watch any EVM address on Ethereum and Arbitrum One.
      </p>
      <form onSubmit={submit} noValidate className="mt-5 space-y-4">
        <div className="space-y-2">
          <label htmlFor={`${id}-name`} className="text-sm font-medium">
            Name
          </label>
          <Input
            id={`${id}-name`}
            name="name"
            placeholder="e.g. Main wallet"
            required
            maxLength={40}
            autoComplete="off"
            aria-invalid={error?.field === "name"}
            aria-describedby={
              error?.field === "name" ? `${id}-error` : undefined
            }
          />
        </div>
        <div className="space-y-2">
          <label htmlFor={`${id}-address`} className="text-sm font-medium">
            Public address
          </label>
          <Input
            id={`${id}-address`}
            name="address"
            placeholder="0x…"
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={error?.field === "address"}
            aria-describedby={`${id}-hint${error?.field === "address" ? ` ${id}-error` : ""}`}
          />
          <p
            id={`${id}-hint`}
            className="text-xs leading-5 text-muted-foreground"
          >
            Use a 0x address. ENS names are not supported. Never enter a private
            key or recovery phrase.
          </p>
        </div>
        {error && (
          <p
            id={`${id}-error`}
            role="alert"
            className="text-sm leading-6 text-destructive"
          >
            {error.message}
          </p>
        )}
        <Button type="submit" className="w-full">
          <Plus aria-hidden="true" />
          Add wallet
        </Button>
      </form>
    </section>
  );
}

function ConnectedWalletChoice() {
  const { address, status } = useConnection();
  const session = useWalletSession();
  const { activeAddress, setActiveAddress } = useWatchWallets();
  const ready = session !== "restoring" && status === "connected" && !!address;

  return (
    <section
      className="rounded-lg border border-border bg-card p-5 sm:p-6"
      aria-labelledby="connected-wallet-choice"
    >
      <h2 id="connected-wallet-choice" className="text-sm font-medium">
        Browser wallet
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {session === "restoring"
          ? "Restoring wallet connection…"
          : ready
            ? "Follow the account selected in your connected extension."
            : "Connect a wallet in the header to use its current account."}
      </p>
      {ready && (
        <p className="mt-3 break-all font-mono text-xs leading-5 text-muted-foreground">
          {address}
        </p>
      )}
      {activeAddress === null && (
        <p className="mt-3 text-xs text-muted-foreground">
          {ready
            ? "Active on Overview and Positions"
            : "Overview and Positions will use your connected wallet."}
        </p>
      )}
      <Button
        type="button"
        variant="ghost"
        className="mt-3 w-full border border-border"
        disabled={!ready || activeAddress === null}
        onClick={() => setActiveAddress(null)}
      >
        {activeAddress === null ? (
          <>
            <Check aria-hidden="true" />
            Connected wallet selected
          </>
        ) : (
          "Use connected wallet"
        )}
      </Button>
    </section>
  );
}

function WalletRow({
  wallet,
  active,
  onNotice,
  onRemovedFocus,
}: {
  wallet: WatchWallet;
  active: boolean;
  onNotice: (message: string) => void;
  onRemovedFocus: () => void;
}) {
  const { setActiveAddress } = useWatchWallets();
  return (
    <li className="min-w-0 py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 break-words font-medium">{wallet.name}</h3>
        {active && (
          <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground">
            <Check className="size-3" aria-hidden="true" />
            Active
          </span>
        )}
      </div>
      <p className="mt-2 select-all break-all font-mono text-xs leading-6 text-muted-foreground">
        {wallet.address}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          className="border border-border"
          disabled={active}
          aria-label={
            active ? `${wallet.name} is active` : `Set ${wallet.name} active`
          }
          onClick={() => {
            setActiveAddress(wallet.address);
            onNotice(`${wallet.name} is now active on Overview and Positions.`);
          }}
        >
          {active ? "Active wallet" : "Set active"}
        </Button>
        <RenameWallet wallet={wallet} onNotice={onNotice} />
        <RemoveWallet
          wallet={wallet}
          active={active}
          onNotice={onNotice}
          onRemovedFocus={onRemovedFocus}
        />
      </div>
    </li>
  );
}

function RenameWallet({
  wallet,
  onNotice,
}: {
  wallet: WatchWallet;
  onNotice: (message: string) => void;
}) {
  const { renameWallet } = useWatchWallets();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const id = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    const result = renameWallet(wallet.address, name);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onNotice(`Wallet renamed to ${name.trim()}.`);
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={`Rename ${wallet.name}`}
        >
          <Pencil aria-hidden="true" />
          Rename
        </Button>
      </DialogTrigger>
      <DialogContent>
        <div>
          <DialogTitle>Rename wallet</DialogTitle>
          <DialogDescription className="break-all">
            {wallet.address}
          </DialogDescription>
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-2">
            <label htmlFor={id} className="text-sm font-medium">
              Wallet name
            </label>
            <Input
              id={id}
              name="name"
              defaultValue={wallet.name}
              maxLength={40}
              required
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? `${id}-error` : undefined}
            />
          </div>
          {error && (
            <p
              id={`${id}-error`}
              role="alert"
              className="text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save name</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RemoveWallet({
  wallet,
  active,
  onNotice,
  onRemovedFocus,
}: {
  wallet: WatchWallet;
  active: boolean;
  onNotice: (message: string) => void;
  onRemovedFocus: () => void;
}) {
  const { removeWallet } = useWatchWallets();
  const [open, setOpen] = useState(false);
  const removed = useRef(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={`Remove ${wallet.name}`}
        >
          <Trash2 aria-hidden="true" />
          Remove
        </Button>
      </DialogTrigger>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (removed.current) {
            event.preventDefault();
            onRemovedFocus();
          }
        }}
      >
        <div>
          <DialogTitle>Remove wallet?</DialogTitle>
          <DialogDescription className="break-words">
            Remove “{wallet.name}” from this browser’s watch list?
            {active
              ? " Overview and Positions will use the next watched address, or your connected wallet if none remain."
              : " You can add this address again later."}
          </DialogDescription>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => {
              removed.current = true;
              setOpen(false);
              removeWallet(wallet.address);
              onNotice(`${wallet.name} removed from your watch list.`);
            }}
          >
            Remove wallet
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
