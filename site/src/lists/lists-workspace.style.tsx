import { Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/layout/page-frame.style";
import { Button } from "@/shared/ui/button";

export function ListsBody({ children }: { children: ReactNode }) {
  return <div className="flex w-full max-w-5xl flex-col gap-4 p-3 sm:p-6">{children}</div>;
}

export function OpenNote({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

/** Cards standing in for the lists on their way; a live region reads out its text, not a name. */
export function LoadingLists({ children }: { children: string }) {
  return (
    <div role="status" className="grid gap-3 sm:grid-cols-2">
      <span className="sr-only">{children}</span>
      <Skeleton size="sm" />
      <Skeleton size="sm" />
    </div>
  );
}

export function EmptyLists({ children }: { children: string }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export function ListSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The cards' container, as one on each card would draw its round corners a shade differently. */
export function ListCards({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul
      aria-label={label}
      className="@container grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2"
    >
      {children}
    </ul>
  );
}

export function ListCard({ children }: { children: ReactNode }) {
  return <li className="flex flex-col rounded-xl border bg-card p-4">{children}</li>;
}

/** The list's name, with Edit and Delete at the far end, apart from the ways to open it; in a
 * list narrower than any phone's at a normal font, they go under the name rather than break it. */
export function ListHead({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 @max-[16rem]:flex-wrap">{children}</div>
  );
}

export function ListName({ children }: { children: string }) {
  return <h3 className="min-w-0 pt-0.5 text-base font-semibold break-words">{children}</h3>;
}

export function ListSummary({ children }: { children: string }) {
  return <p className="mt-1 text-sm break-words text-muted-foreground">{children}</p>;
}

export function ListFirstDay({ children }: { children: string }) {
  return <p className="mt-1 text-xs text-muted-foreground">{children}</p>;
}

export function ListUnsaved({ children }: { children: string }) {
  return <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">{children}</p>;
}

export function CardActions({ children }: { children: ReactNode }) {
  return <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">{children}</div>;
}

// A narrow list, as at a large font, wraps a button's words rather than run it off the edge.
const NARROW_OPEN =
  "@max-[16rem]:h-auto @max-[16rem]:min-h-7 @max-[16rem]:shrink @max-[16rem]:py-1 @max-[16rem]:whitespace-normal";

export function OpenButton({
  secondary = false,
  label,
  onClick,
  children,
}: {
  secondary?: boolean;
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      size="sm"
      variant={secondary ? "secondary" : "default"}
      aria-label={label}
      onClick={onClick}
      className={NARROW_OPEN}
    >
      {children}
    </Button>
  );
}

/** Pulled into the card's corner by the ghost buttons' own padding, so their icons line up with
 * the card's text. */
export function CardChanges({ children }: { children: ReactNode }) {
  return (
    <div className="-me-2 -mt-1 flex shrink-0 items-center gap-2 @max-[16rem]:-ms-2">
      {children}
    </div>
  );
}

export function EditButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button size="sm" variant="ghost" disabled={disabled} aria-label={label} onClick={onClick}>
      <Pencil aria-hidden="true" />
      {children}
    </Button>
  );
}

export function DeleteButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20"
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
    >
      <Trash2 aria-hidden="true" />
    </Button>
  );
}
