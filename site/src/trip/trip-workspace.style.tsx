import type { ReactNode } from "react";

export function TripBody({ children }: { children: ReactNode }) {
  return <div className="flex w-full min-w-0 flex-col gap-4 p-3 sm:gap-6 sm:p-6">{children}</div>;
}

export function TripResults({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-4 sm:gap-6">{children}</div>;
}
