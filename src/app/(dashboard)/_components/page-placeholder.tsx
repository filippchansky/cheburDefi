import { PanelTop } from "lucide-react";

export function PagePlaceholder({ title }: { title: string }) {
  return (
    <section className="flex flex-1 flex-col" aria-labelledby="page-heading">
      <h1 id="page-heading" className="text-2xl font-semibold tracking-tight">
        {title}
      </h1>
      <div className="flex min-h-80 flex-1 flex-col items-center justify-center py-16 text-center">
        <div className="mb-5 flex size-12 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
          <PanelTop className="size-5" strokeWidth={1.5} aria-hidden="true" />
        </div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-2 max-w-64 text-sm leading-6 text-muted-foreground">
          This section is not available yet.
        </p>
      </div>
    </section>
  );
}
