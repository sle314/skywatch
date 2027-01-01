import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

/** A column spans the row's 28 rows (`COLUMN_ROWS`) as a subgrid, the one shown above outlined
 * and the best overall tinted; each part keeps its own space below, as the rows have no gap. */
export function ColumnFrame({
  label,
  selected,
  best,
  children,
}: {
  label: string;
  selected: boolean;
  best: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      data-selected={selected || undefined}
      data-best={best || undefined}
      className="row-span-28 grid snap-start grid-rows-subgrid rounded-xl bg-card p-3 ring-1 ring-foreground/10 data-best:bg-amber-50 data-selected:ring-2 data-selected:ring-primary dark:data-best:bg-amber-950/40"
    >
      {children}
    </section>
  );
}

/** Focused after Select, or when the column next to it is removed; no tab stop of its own. */
export function ColumnHeader({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div
      id={id}
      tabIndex={-1}
      className="flex flex-wrap items-center justify-between gap-2 rounded-md pb-2 outline-offset-2"
    >
      {children}
    </div>
  );
}

export function ColumnLabel({ children }: { children: string }) {
  return <h3 className="text-sm font-semibold">{children}</h3>;
}

export function ColumnVariant({ children }: { children: string }) {
  return <p className="order-last basis-full text-sm text-muted-foreground">{children}</p>;
}

export function BestOverall({ children }: { children: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold text-amber-950">
      <Star aria-hidden className="size-3.5 fill-current" />
      {children}
    </span>
  );
}

export function ShownAbove({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}

export function ColumnButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button size="sm" variant="outline" onClick={onClick}>
      {children}
    </Button>
  );
}

export function ColumnNotes({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 pb-2 text-sm">{children}</div>;
}

export function ColumnNote({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <div
      data-loading={loading || undefined}
      className="flex flex-wrap items-center gap-2 text-muted-foreground data-loading:animate-pulse"
    >
      {children}
    </div>
  );
}

export function NoteText({ children }: { children: string }) {
  return <p>{children}</p>;
}

export function NoteButton({
  onClick,
  children,
}: {
  /** Null while it can't help: the button shows, off. */
  onClick: (() => void) | null;
  children: string;
}) {
  return (
    <Button size="sm" variant="outline" disabled={onClick === null} onClick={onClick ?? undefined}>
      {children}
    </Button>
  );
}

/** A summary line named in every column, so a column read alone still says what each line is. */
export function SummaryCell({
  label,
  value,
  best,
}: {
  label: string;
  value: string;
  /** The Best tag, on the line this trip wins. */
  best: string | null;
}) {
  return (
    <div className="flex flex-col pb-2">
      <span className="flex items-center gap-1.5 text-2xs text-muted-foreground">
        {label}
        {best && (
          <span className="rounded-sm bg-primary px-1 font-semibold text-primary-foreground">
            {best}
          </span>
        )}
      </span>
      <span className="text-sm">{value}</span>
    </div>
  );
}

/** Keeps a line's row where a trip has nothing to say on it. */
export function SummaryBlank() {
  return <div aria-hidden="true" />;
}
