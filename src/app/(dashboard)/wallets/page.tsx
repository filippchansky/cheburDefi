import type { Metadata } from "next";

import { PagePlaceholder } from "@/app/(dashboard)/_components/page-placeholder";

export const metadata: Metadata = { title: "Wallets" };

export default function WalletsPage() {
  return <PagePlaceholder title="Wallets" />;
}
