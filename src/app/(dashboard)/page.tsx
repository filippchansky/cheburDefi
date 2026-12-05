import type { Metadata } from "next";

import { PagePlaceholder } from "@/app/(dashboard)/_components/page-placeholder";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return <PagePlaceholder title="Overview" />;
}
