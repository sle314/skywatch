import { Plus, X } from "lucide-react";
import type { ChangeEvent, FocusEvent, KeyboardEvent, ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";

function FieldsetLegend({ children }: { children: string }) {
  return (
    <legend className="mb-1.5 text-2xs font-medium tracking-wider text-muted-foreground uppercase sm:text-xs">
      {children}
    </legend>
  );
}

export function DriveFieldset({
  ref,
  legend,
  onBlur,
  children,
}: {
  ref: Ref<HTMLFieldSetElement>;
  legend: string;
  onBlur: (event: FocusEvent<HTMLFieldSetElement>) => void;
  children: ReactNode;
}) {
  return (
    <fieldset ref={ref} onBlur={onBlur} className="flex flex-col gap-1.5">
      <FieldsetLegend>{legend}</FieldsetLegend>
      {children}
    </fieldset>
  );
}

export function DriveList({ children }: { children: ReactNode }) {
  return <ol className="flex flex-col gap-1.5 empty:hidden">{children}</ol>;
}

export function DriveRow({ children }: { children: ReactNode }) {
  return <li className="flex flex-wrap items-center gap-2 text-sm">{children}</li>;
}

export function DriveDayName({ children }: { children: string }) {
  return <span className="w-14 text-muted-foreground">{children}</span>;
}

/** A day's hours, or one of the breaks' numbers; `errorId` names the error shown for it, if any. */
export function DriveHoursInput({
  ref,
  label,
  value,
  errorId,
  disabled = false,
  onChange,
  onBlur,
  onKeyDown,
}: {
  ref?: Ref<HTMLInputElement>;
  label: string;
  value: string;
  errorId: string | null;
  disabled?: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <input
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      aria-invalid={errorId !== null}
      aria-describedby={errorId ?? undefined}
      value={value}
      disabled={disabled}
      onChange={onChange}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className="h-8 w-20 rounded-lg bg-secondary px-3 font-mono text-sm tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive/50"
    />
  );
}

export function DriveHoursError({ id, children }: { id: string; children: string }) {
  return (
    <span id={id} className="basis-full text-xs text-destructive">
      {children}
    </span>
  );
}

export function DriveUnit({ children }: { children: string }) {
  return <span className="text-muted-foreground">{children}</span>;
}

export function RemoveDayButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={onClick}>
      <X aria-hidden="true" />
    </Button>
  );
}

export function DriveNote({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

export function DriveActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

export function AddDayButton({
  ref,
  disabled,
  onClick,
  children,
}: {
  ref: Ref<HTMLButtonElement>;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button ref={ref} variant="outline" size="sm" disabled={disabled} onClick={onClick}>
      <Plus aria-hidden="true" />
      {children}
    </Button>
  );
}

export function NonStopButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick}>
      {children}
    </Button>
  );
}

/** A day ending at a chosen night: its driving to there, and a button to drop the night. */
export function DriveChosenNight({ children }: { children: ReactNode }) {
  return <div className="flex basis-full flex-wrap items-center gap-x-2">{children}</div>;
}

export function RemoveNightButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button type="button" size="xs" variant="ghost" aria-label={label} onClick={onClick}>
      {children}
    </Button>
  );
}

export function BreaksFieldset({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <FieldsetLegend>{legend}</FieldsetLegend>
      {children}
    </fieldset>
  );
}

export function BreaksToggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: string;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      {children}
    </label>
  );
}

export function BreaksRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 text-sm">{children}</div>;
}
