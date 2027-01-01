import { Star } from "lucide-react";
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
 * different trips sit side by side; a row no column fills takes no room, as rows have no gap. The
 * padding keeps the outline of the trip shown from being clipped by the scrolling. */
export function ColumnsRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="grid grid-rows-[repeat(28,auto)] snap-x snap-mandatory auto-cols-[85%] grid-flow-col gap-x-3 overflow-x-auto scroll-px-1 p-1 pb-2 sm:auto-cols-[minmax(16rem,1fr)]"
    >
      {children}
    </section>
  );
}

/** Which trip is best and why, read without scrolling through the columns; starred, as its
 * column is, only when one trip is picked. */
export function Winners({
  label,
  starred,
  children,
}: {
  label: string;
  starred: boolean;
  children: string;
}) {
  return (
    <p
      aria-live="polite"
      data-starred={starred || undefined}
      className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm font-medium empty:sr-only data-starred:bg-amber-50 dark:data-starred:bg-amber-950/40"
    >
      {starred && (
        <Star aria-hidden className="mt-0.5 size-4 shrink-0 fill-amber-500 text-amber-500" />
      )}
      {children && (
        <span>
          <span className="sr-only">{label}: </span>
          {children}
        </span>
      )}
    </p>
  );
}
