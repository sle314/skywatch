import type { ReactNode } from "react";

export function CompareItems({ children }: { children: ReactNode }) {
  return <ul className="flex flex-col gap-1">{children}</ul>;
}

export function CompareItem({ children }: { children: ReactNode }) {
  return <li className="flex flex-col gap-0.5">{children}</li>;
}

/** Why an item, or every item, is off, read as its description. */
export function CompareRefused({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="px-2 text-xs text-muted-foreground">
      {children}
    </p>
  );
}
