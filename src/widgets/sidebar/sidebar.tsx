import { Hexagon, LockKeyhole } from "lucide-react";
import Link from "next/link";

import { supportedChains } from "@/shared/config/chains";
import { Navigation } from "@/widgets/sidebar/navigation";

export function Sidebar() {
  return (
    <aside className="sticky top-0 flex h-dvh w-16 shrink-0 flex-col border-r border-border bg-card md:w-60">
      <Link
        href="/"
        aria-label="cheburDefi home"
        className="flex h-20 shrink-0 items-center justify-center gap-2.5 border-b border-border outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:justify-start md:px-6"
      >
        <Hexagon
          className="size-6 shrink-0 text-foreground"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <span className="hidden text-lg font-semibold tracking-tight md:block">
          chebur<span className="text-muted-foreground">Defi</span>
        </span>
      </Link>
      <Navigation />
      <div className="border-t border-border p-3 md:p-5">
        <div className="hidden text-xs font-medium md:block">
          {supportedChains.map((chain) => chain.name).join(" · ")}
        </div>
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground md:mt-2 md:justify-start">
          <LockKeyhole className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only md:not-sr-only">Read-only</span>
        </div>
      </div>
    </aside>
  );
}
