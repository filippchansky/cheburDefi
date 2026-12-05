"use client";

import { usePathname } from "next/navigation";

import { getCurrentPage } from "@/shared/config/navigation";

export function PageTitle() {
  const pathname = usePathname();

  return (
    <p className="text-sm font-medium">
      <span className="hidden text-muted-foreground sm:inline">Workspace</span>
      <span aria-hidden="true" className="mx-3 hidden text-border sm:inline">
        /
      </span>
      {getCurrentPage(pathname)?.title ?? "cheburDefi"}
    </p>
  );
}
