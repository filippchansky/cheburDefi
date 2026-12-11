import type { Metadata } from "next";

import { ManageWallets } from "@/features/manage-wallets/manage-wallets";

export const metadata: Metadata = { title: "Wallets" };

export default function WalletsPage() {
  return (
    <div className="w-full max-w-6xl">
      <h1 className="text-2xl font-semibold tracking-tight">Wallets</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Manage watched addresses and choose the wallet used on Overview and
        Positions.
      </p>
      <ManageWallets />
    </div>
  );
}
