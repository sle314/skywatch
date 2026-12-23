import { ChevronLeft, ChevronRight, LoaderCircle, MapPin } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function ComparePanel({ children }: { children: ReactNode }) {
  return <section className="flex flex-1 flex-col overflow-y-auto">{children}</section>;
}

export function DayStepper({ children }: { children: ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex items-center justify-center gap-1.5 border-b bg-card px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
      {children}
    </div>
  );
}

export function StepButton({
  direction,
  label,
  disabled,
  onClick,
}: {
  direction: "previous" | "next";
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <Button variant="ghost" size="icon" aria-label={label} disabled={disabled} onClick={onClick}>
      <Icon aria-hidden="true" />
    </Button>
  );
}

export function StepperDay({ children }: { children: ReactNode }) {
  return (
    <div aria-live="polite" className="min-w-32 text-center sm:min-w-44">
      {children}
    </div>
  );
}

export function StepperWeekday({ children }: { children: string }) {
  return <h2 className="text-xs font-semibold tracking-tight sm:text-sm">{children}</h2>;
}

export function StepperDate({ children }: { children: string }) {
  return <p className="font-mono text-[10px] text-muted-foreground sm:text-xs">{children}</p>;
}

export function DayChoice({ children }: { children: ReactNode }) {
  return <div className="flex justify-end px-3 pt-3 sm:px-6">{children}</div>;
}

export function CityRows({ children }: { children: ReactNode }) {
  return <ul className="flex-1 space-y-4 p-3 sm:space-y-6 sm:p-6">{children}</ul>;
}

export function NoCities({ children }: { children: string }) {
  return (
    <p className="flex h-32 items-center justify-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function CityRowHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 px-1">
      <MapPin aria-hidden="true" className="size-4 text-muted-foreground" />
      {children}
    </h3>
  );
}

/** The place's name, which opens its forecast in a dialog. */
export function CityNameButton({
  label,
  onOpen,
  children,
}: {
  label: string;
  onOpen: (button: HTMLButtonElement) => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      onClick={(event) => onOpen(event.currentTarget)}
      className="rounded-sm text-sm font-semibold tracking-tight underline-offset-4 hover:underline focus-visible:underline"
    >
      {children}
    </button>
  );
}

export function CityRowCountry({ children }: { children: string }) {
  return <span className="text-xs font-normal text-muted-foreground">{children}</span>;
}

export function CityRowDay({ children }: { children: string }) {
  return <span className="ml-auto font-mono text-xs text-muted-foreground">{children}</span>;
}

/** A native select, which phones show as their own picker, named by its wrapping label. */
export function VisitDaySelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
}) {
  return (
    <label className="mb-2 flex items-center gap-2 px-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={onChange}
        className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        {children}
      </select>
    </label>
  );
}

export function RowNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-32 flex-col items-center justify-center gap-2 rounded-xl bg-card ring-1 ring-foreground/10">
      {children}
    </div>
  );
}

export function RowSpinner({ label }: { label: string }) {
  return (
    <span role="status" aria-label={label}>
      <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-muted-foreground" />
    </span>
  );
}

export function RowText({ failed = false, children }: { failed?: boolean; children: string }) {
  return (
    <p className={failed ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
      {children}
    </p>
  );
}
