import type { ReactNode } from "react";

/** What the server sends until the browser has read where the lists are kept. */
export function ListsFallback({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex min-h-0 flex-1 flex-col">
      <div className="h-28 animate-pulse border-b bg-card" />
      <div className="grid max-w-3xl gap-3 p-6 sm:grid-cols-2">
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}

export function ListsPage({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}
