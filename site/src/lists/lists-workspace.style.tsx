import { LoaderCircle, Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function ListsLayout({ children }: { children: ReactNode }) {
  return <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>;
}

export function ListsHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b bg-card px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
      {children}
    </div>
  );
}

export function ListsTitleBlock({ children }: { children: ReactNode }) {
  return <div className="min-w-0">{children}</div>;
}

export function ListsTitle({ children }: { children: string }) {
  return <h1 className="truncate text-base font-semibold tracking-tight sm:text-xl">{children}</h1>;
}

export function ListsSubtitle({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function ListsBody({ children }: { children: ReactNode }) {
  return <div className="flex w-full max-w-5xl flex-col gap-4 p-3 sm:p-6">{children}</div>;
}

export function OpenNote({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function LoadingLists({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"
    >
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      {children}
    </p>
  );
}

export function EmptyLists({ children }: { children: string }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export function ListCards({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="grid gap-3 sm:grid-cols-2">
      {children}
    </ul>
  );
}

export function ListCard({ children }: { children: ReactNode }) {
  return <li className="flex flex-col rounded-xl border bg-card p-4">{children}</li>;
}

/** The list's name, with Edit and Delete at the far end, apart from the ways to open it. */
export function ListHead({ children }: { children: ReactNode }) {
  return <div className="flex items-start justify-between gap-3">{children}</div>;
}

export function ListName({ children }: { children: string }) {
  return <h2 className="min-w-0 pt-0.5 text-base font-semibold break-words">{children}</h2>;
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

/** Pulled into the card's corner by the ghost buttons' own padding, so their icons line up with
 * the card's text. */
export function CardChanges({ children }: { children: ReactNode }) {
  return <div className="-me-2 -mt-1 flex shrink-0 items-center gap-2">{children}</div>;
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
