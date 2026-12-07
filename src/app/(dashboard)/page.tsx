import type { Metadata } from "next";

import { WalletBalance } from "@/entities/wallet/wallet-balance";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your wallet, at a glance.
      </p>
      <WalletBalance />
    </div>
  );
}
