import type { Metadata } from "next";

import { PagePlaceholder } from "@/app/(dashboard)/_components/page-placeholder";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return <PagePlaceholder title="Settings" />;
}
