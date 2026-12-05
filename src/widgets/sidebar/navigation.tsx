"use client";

import {
  ChartNoAxesCombined,
  Layers3,
  LayoutGrid,
  Settings2,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { getCurrentPage, navigation } from "@/shared/config/navigation";
import { cn } from "@/shared/lib/utils";

const icons = {
  "/": LayoutGrid,
  "/positions": Layers3,
  "/analytics": ChartNoAxesCombined,
  "/wallets": Wallet,
  "/settings": Settings2,
};

export function Navigation() {
  const pathname = usePathname();
  const currentPage = getCurrentPage(pathname);

  return (
    <nav aria-label="Main navigation" className="flex-1 px-2 py-6 md:px-4">
      <p className="mb-3 hidden px-3 text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase md:block">
        Workspace
      </p>
      <ul className="space-y-1">
        {navigation.map(({ href, title }) => {
          const Icon = icons[href];
          const isActive = currentPage?.href === href;

          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                title={title}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-3 rounded-md border border-transparent px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring md:justify-start",
                  isActive &&
                    "border-border bg-secondary text-secondary-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="sr-only md:not-sr-only">{title}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
