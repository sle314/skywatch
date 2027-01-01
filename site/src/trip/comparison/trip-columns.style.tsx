import type { ReactNode } from "react";

export function ColumnsArea({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

export function ColumnsBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

/** The columns side by side, at least 16rem each; narrower, the row scrolls sideways, a phone's
 * column leaving room for the next to peek in. Its 14 rows (the header, the notes, then the 12
 * summary lines) are shared by every column, so the lines of different trips sit side by side. */
export function ColumnsRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="grid grid-rows-[repeat(14,auto)] snap-x snap-mandatory auto-cols-[85%] grid-flow-col gap-x-3 overflow-x-auto pb-2 sm:auto-cols-[minmax(16rem,1fr)]"
    >
      {children}
    </section>
  );
}
