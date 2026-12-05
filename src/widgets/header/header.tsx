import { ThemeToggle } from "@/features/theme-toggle/theme-toggle";
import { PageTitle } from "@/widgets/header/page-title";

export function Header() {
  return (
    <header className="flex h-20 shrink-0 items-center justify-between gap-4 border-b border-border px-5 md:px-10">
      <PageTitle />
      <ThemeToggle />
    </header>
  );
}
