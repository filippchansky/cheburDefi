import { getAddress, isAddress, zeroAddress, type Address } from "viem";
import { z } from "zod";
import { createStore } from "zustand/vanilla";

export const watchWalletStorageKey = "cheburDefi.watch-wallets";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(40, "Use 40 characters or fewer.");
const addressSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      isAddress(value, { strict: true }) && value.toLowerCase() !== zeroAddress,
    "Enter a valid EVM address with a correct checksum. ENS names and the zero address are not supported.",
  )
  .transform((value) => getAddress(value));
const walletSchema = z.object({ name: nameSchema, address: addressSchema });
const savedSchema = z.object({
  version: z.literal(1),
  wallets: z
    .array(walletSchema)
    .refine(
      (wallets) =>
        new Set(wallets.map((wallet) => wallet.address.toLowerCase())).size ===
        wallets.length,
    ),
  activeAddress: addressSchema.nullable(),
});

export type WatchWallet = z.infer<typeof walletSchema>;
type Preferences = { wallets: WatchWallet[]; activeAddress: Address | null };
type ActionResult =
  | { ok: true }
  | { ok: false; field: "name" | "address" | "form"; message: string };
type WatchWalletState = Preferences & {
  hasHydrated: boolean;
  storageIssue: "unavailable" | "invalid" | null;
  hydrate: () => void;
  addWallet: (name: string, address: string) => ActionResult;
  renameWallet: (address: Address, name: string) => ActionResult;
  removeWallet: (address: Address) => void;
  setActiveAddress: (address: Address | null) => void;
};

// One store per provider tree. Neither browser preferences nor SSR state are global.
export function createWatchWalletStore() {
  return createStore<WatchWalletState>()((set, get) => {
    function save(preferences: Preferences) {
      let storageIssue: WatchWalletState["storageIssue"] = null;
      try {
        window.localStorage.setItem(
          watchWalletStorageKey,
          JSON.stringify({ version: 1, ...preferences }),
        );
      } catch {
        storageIssue = "unavailable";
      }
      set({ ...preferences, storageIssue });
    }

    return {
      wallets: [],
      activeAddress: null,
      hasHydrated: false,
      storageIssue: null,
      hydrate() {
        if (get().hasHydrated) return;
        try {
          const raw = window.localStorage.getItem(watchWalletStorageKey);
          if (raw === null) {
            set({ hasHydrated: true });
            return;
          }
          const saved = savedSchema.safeParse(JSON.parse(raw));
          if (!saved.success) {
            set({ hasHydrated: true, storageIssue: "invalid" });
            return;
          }
          const { wallets, activeAddress } = saved.data;
          set({
            wallets,
            activeAddress:
              activeAddress === null
                ? null
                : (wallets.find((wallet) => wallet.address === activeAddress)
                    ?.address ??
                  wallets[0]?.address ??
                  null),
            hasHydrated: true,
          });
        } catch (error) {
          set({
            hasHydrated: true,
            storageIssue:
              error instanceof SyntaxError ? "invalid" : "unavailable",
          });
        }
      },
      addWallet(name, address) {
        if (!get().hasHydrated)
          return {
            ok: false,
            field: "form",
            message: "Wait for saved wallets to load.",
          };
        const parsed = walletSchema.safeParse({ name, address });
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          return {
            ok: false,
            field: issue.path[0] === "name" ? "name" : "address",
            message: issue.message,
          };
        }
        const { wallets, activeAddress } = get();
        if (wallets.some((wallet) => wallet.address === parsed.data.address)) {
          return {
            ok: false,
            field: "address",
            message: "This address is already in your watch list.",
          };
        }
        save({
          wallets: [...wallets, parsed.data],
          activeAddress:
            wallets.length === 0 ? parsed.data.address : activeAddress,
        });
        return { ok: true };
      },
      renameWallet(address, name) {
        const parsed = nameSchema.safeParse(name);
        if (!parsed.success)
          return {
            ok: false,
            field: "name",
            message: parsed.error.issues[0].message,
          };
        const { wallets, activeAddress } = get();
        if (!wallets.some((wallet) => wallet.address === address))
          return {
            ok: false,
            field: "form",
            message: "This wallet is no longer in your watch list.",
          };
        save({
          wallets: wallets.map((wallet) =>
            wallet.address === address
              ? { ...wallet, name: parsed.data }
              : wallet,
          ),
          activeAddress,
        });
        return { ok: true };
      },
      removeWallet(address) {
        if (!get().hasHydrated) return;
        const wallets = get().wallets.filter(
          (wallet) => wallet.address !== address,
        );
        save({
          wallets,
          activeAddress:
            get().activeAddress === address
              ? (wallets[0]?.address ?? null)
              : get().activeAddress,
        });
      },
      setActiveAddress(address) {
        const { wallets, hasHydrated } = get();
        if (
          !hasHydrated ||
          (address !== null &&
            !wallets.some((wallet) => wallet.address === address))
        )
          return;
        save({ wallets, activeAddress: address });
      },
    };
  });
}
