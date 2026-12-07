import type { Metadata } from "next";

import { WalletBalance } from "@/entities/wallet/wallet-balance";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="sr-only">Overview</h1>
      <WalletBalance />
    </div>
  );
}
