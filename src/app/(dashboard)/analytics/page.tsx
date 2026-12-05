import type { Metadata } from "next";

import { PagePlaceholder } from "@/app/(dashboard)/_components/page-placeholder";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return <PagePlaceholder title="Analytics" />;
}
