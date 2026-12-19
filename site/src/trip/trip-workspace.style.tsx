import type { ReactNode } from "react";

export function TripLayout({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>;
}

export function TripHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b bg-card px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
      {children}
    </div>
  );
}

export function TripTitleBlock({ children }: { children: ReactNode }) {
  return <div className="min-w-0">{children}</div>;
}

export function TripTitle({ children }: { children: string }) {
  return <h1 className="truncate text-base font-semibold tracking-tight sm:text-xl">{children}</h1>;
}

export function TripSubtitle({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function TripBody({ children }: { children: ReactNode }) {
  return (
    <div className="grid w-full max-w-6xl gap-4 p-3 sm:gap-6 sm:p-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
      {children}
    </div>
  );
}

export function TripResults({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-4 sm:gap-6">{children}</div>;
}
