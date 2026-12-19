import type { ReactNode } from "react";

/** What the server sends until the browser has read the saved cities. */
export function WorkspaceFallback({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex min-h-0 flex-1">
      <div className="hidden w-72 shrink-0 animate-pulse border-r bg-card md:block" />
      <div className="flex flex-1 flex-col">
        <div className="h-36 animate-pulse border-b bg-card" />
        <div className="flex-1 space-y-4 p-6">
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  );
}

export function ForecastPage({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}
