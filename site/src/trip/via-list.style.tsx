import { ChevronDown, ChevronUp, MapPin, TriangleAlert, X } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";

export function ViaListRoot({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-1.5">{children}</div>;
}

export function ViaCaption({ id, children }: { id: string; children: string }) {
  return (
    <span
      id={id}
      className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase sm:text-xs"
    >
      {children}
    </span>
  );
}

export function ViaChips({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noRedundantRoles: Safari drops the list role from a list without markers.
    <ol role="list" aria-labelledby={labelledBy} className="flex flex-col gap-1.5">
      {children}
    </ol>
  );
}

export function ViaChip({ children }: { children: ReactNode }) {
  return (
    <li className="flex min-h-9 items-center gap-2 rounded-lg bg-secondary py-1 pr-1 pl-3">
      <MapPin aria-hidden="true" className="size-4 shrink-0 text-primary" />
      {children}
    </li>
  );
}

/** Its place in the order, shown; the list itself says it to a screen reader. */
export function ViaNumber({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="text-xs font-semibold text-muted-foreground tabular-nums">
      {children}
    </span>
  );
}

export function ViaName({ children }: { children: string }) {
  return <span className="min-w-0 flex-1 truncate text-sm font-medium">{children}</span>;
}

/** A note under the list that so many places to pass get complicated, which blocks nothing, or
 * that the trip passes as many as it can, so the search adds no more. A live region mounted with
 * the list, so the note is announced as it appears; empty, it takes no room. */
export function ViaWarning({ id, children }: { id: string; children: string | null }) {
  return (
    <div id={id} role="status" className="empty:-mt-1.5">
      {children && (
        <p className="flex items-start gap-1.5 text-xs font-medium text-destructive">
          <TriangleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {children}
        </p>
      )}
    </div>
  );
}

/** Says each move and removal to a screen reader. */
export function ViaStatus({ children }: { children: string }) {
  return (
    <p role="status" className="sr-only">
      {children}
    </p>
  );
}

export function MoveVia({
  ref,
  label,
  direction,
  onClick,
}: {
  ref?: Ref<HTMLButtonElement>;
  label: string;
  direction: "up" | "down";
  onClick: () => void;
}) {
  return (
    <Button ref={ref} variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>
      {direction === "up" ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
    </Button>
  );
}

export function RemoveVia({
  ref,
  label,
  onClick,
}: {
  ref?: Ref<HTMLButtonElement>;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button ref={ref} variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>
      <X aria-hidden="true" />
    </Button>
  );
}
