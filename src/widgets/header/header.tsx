import { ThemeToggle } from "@/features/theme-toggle/theme-toggle";
import { WalletConnection } from "@/features/wallet-connection/wallet-connection";
import { PageTitle } from "@/widgets/header/page-title";

export function Header() {
  return (
    <header className="flex min-h-20 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-3 sm:flex-nowrap sm:px-5 md:px-10">
      <PageTitle />
      <div className="flex items-center gap-1 sm:gap-2">
        <WalletConnection />
        <ThemeToggle />
      </div>
    </header>
  );
}
