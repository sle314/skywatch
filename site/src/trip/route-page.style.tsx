import type { ReactNode } from "react";

/** What the server sends until the browser knows the viewer's time zone. */
export function TripFallback({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex min-h-0 flex-1 flex-col">
      <div className="h-28 animate-pulse border-b bg-card" />
      <div className="grid gap-6 p-6 lg:grid-cols-[20rem_1fr]">
        <div className="h-96 animate-pulse rounded-xl bg-muted" />
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}

export function RoutePage({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}
