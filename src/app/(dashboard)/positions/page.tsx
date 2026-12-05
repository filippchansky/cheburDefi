import type { Metadata } from "next";

import { PagePlaceholder } from "@/app/(dashboard)/_components/page-placeholder";

export const metadata: Metadata = { title: "Positions" };

export default function PositionsPage() {
  return <PagePlaceholder title="Positions" />;
}
