import type { ReactNode } from "react";

import { Header } from "@/widgets/header/header";
import { Sidebar } from "@/widgets/sidebar/sidebar";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main-content"
        className="sr-only fixed top-3 left-3 z-50 rounded-md bg-primary px-4 py-3 text-sm text-primary-foreground focus:not-sr-only"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 flex-col px-5 py-10 outline-none md:px-10 md:py-12"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
