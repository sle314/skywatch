import type { ReactNode } from "react";

export function ColumnsArea({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

export function ColumnsBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

/** The columns side by side, at least 16rem each; narrower, the row scrolls sideways, a phone's
 * column leaving room for the next to peek in. Its 28 rows (`COLUMN_ROWS`: the header, the notes,
 * the 12 summary lines, then up to 14 days) are shared by every column, so the lines and days of
 * different trips sit side by side; a row no column fills takes no room, as rows have no gap. */
export function ColumnsRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="grid grid-rows-[repeat(28,auto)] snap-x snap-mandatory auto-cols-[85%] grid-flow-col gap-x-3 overflow-x-auto pb-2 sm:auto-cols-[minmax(16rem,1fr)]"
    >
      {children}
    </section>
  );
}

/** The best trip on each measure, read without scrolling through the columns. */
export function Winners({ label, children }: { label: string; children: string }) {
  return (
    <p aria-live="polite" className="text-sm">
      <span className="sr-only">{label}: </span>
      {children}
    </p>
  );
}
