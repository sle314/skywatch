import { CalendarClock, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";

export function AdviceSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10 sm:p-4"
    >
      {children}
    </section>
  );
}

export function AdviceHeading({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-2 px-1">{children}</div>;
}

export function AdviceTitle({ children }: { children: string }) {
  return <h2 className="text-sm font-semibold tracking-tight">{children}</h2>;
}

export function AdviseButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      <CalendarClock aria-hidden="true" />
      {children}
    </Button>
  );
}

export function AdviceSpinner({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      {label}
    </p>
  );
}

export function AdviceError({ message, children }: { message: string; children: ReactNode }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 px-1">
      <p className="text-sm text-destructive">{message}</p>
      {children}
    </div>
  );
}

export function RetryButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button size="sm" variant="outline" onClick={onClick}>
      {children}
    </Button>
  );
}

export function AdviceSentence({ children }: { children: string }) {
  return (
    <p role="status" className="px-1 text-sm">
      {children}
    </p>
  );
}

export function AdviceOptions({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ol aria-label={label} className="divide-y rounded-lg ring-1 ring-foreground/10 empty:hidden">
      {children}
    </ol>
  );
}

export function AdviceOption({ children }: { children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 py-2">
      {children}
    </li>
  );
}

export function OptionText({ children }: { children: ReactNode }) {
  return <span className="flex min-w-0 flex-col">{children}</span>;
}

export function OptionWhen({ children }: { children: string }) {
  return <span className="text-sm font-medium tabular-nums">{children}</span>;
}

export function OptionVerdict({ children }: { children: string }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}

/** Sets the departure; its label names the time, as every row's button reads the same. */
export function LeaveButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button size="sm" variant="secondary" aria-label={label} onClick={onClick}>
      {children}
    </Button>
  );
}

export function YoursTag({ children }: { children: string }) {
  return <span className="text-xs font-medium text-primary">{children}</span>;
}
