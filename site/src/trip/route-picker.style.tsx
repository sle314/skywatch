import { Clock, LoaderCircle, Ruler } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils";

export function PickerSection({ children }: { children: ReactNode }) {
  return <section className="flex flex-col gap-3">{children}</section>;
}

export function PickerTitle({ children }: { children: string }) {
  return <h2 className="px-1 text-sm font-semibold tracking-tight">{children}</h2>;
}

export function EmptyNote({ children }: { children: string }) {
  return (
    <p className="rounded-xl bg-card p-6 text-center text-sm text-muted-foreground ring-1 ring-foreground/10">
      {children}
    </p>
  );
}

export function PickerSpinner({ label }: { label: string }) {
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 rounded-xl bg-card p-6 text-sm text-muted-foreground ring-1 ring-foreground/10"
    >
      <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
      {label}
    </p>
  );
}

export function ErrorNote({ message, children }: { message: string; children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 rounded-xl bg-card p-6 text-center ring-1 ring-foreground/10"
    >
      <p className="text-sm text-destructive">{message}</p>
      {children}
    </div>
  );
}

export function RouteCards({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {children}
    </div>
  );
}

export function RouteCard({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a card holds more than a radio input's label can
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "flex flex-col gap-1.5 rounded-xl bg-card p-4 text-left ring-1 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        selected ? "ring-2 ring-primary" : "ring-foreground/10 hover:bg-secondary/60",
      )}
    >
      {children}
    </button>
  );
}

export function CardName({ children }: { children: string }) {
  return <span className="text-sm font-semibold">{children}</span>;
}

export function CardFacts({ distance, duration }: { distance: string; duration: string }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium tabular-nums">
      <span className="inline-flex items-center gap-1">
        <Ruler aria-hidden="true" className="size-3.5 text-muted-foreground" />
        {distance}
      </span>
      <span className="inline-flex items-center gap-1">
        <Clock aria-hidden="true" className="size-3.5 text-muted-foreground" />
        {duration}
      </span>
    </span>
  );
}

export function CardRoads({ children }: { children: string }) {
  return <span className="text-xs font-medium text-primary">{children}</span>;
}

export function CardCountries({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}
