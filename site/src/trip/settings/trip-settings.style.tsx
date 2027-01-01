import {
  ArrowDownUp,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Info,
  RotateCcw,
  Search,
} from "lucide-react";
import type { ChangeEvent, FocusEvent, MouseEvent, ReactNode, Ref, RefCallback } from "react";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Slider } from "@/shared/ui/slider";
import { cn } from "@/shared/utils";

export function SettingsArea({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

/** The trip searched, in one line, with the button that opens its settings beside it, or under
 * it once the line would be too narrow to read, as at a large font. A click anywhere on it
 * presses that button. */
export function SettingsSummary({
  ref,
  children,
}: {
  ref: RefCallback<HTMLElement>;
  children: ReactNode;
}) {
  return (
    <div
      ref={ref}
      className="relative flex flex-wrap items-center gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10 hover:bg-muted/50"
    >
      {children}
    </div>
  );
}

export function TripSummaryLine({ children }: { children: string }) {
  return <p className="min-w-0 flex-1 basis-40 text-sm font-medium">{children}</p>;
}

export function EditButton({
  ref,
  expanded,
  controls,
  onClick,
  children,
}: {
  ref: Ref<HTMLButtonElement>;
  expanded: boolean;
  controls: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      ref={ref}
      variant="outline"
      size="sm"
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onClick}
      // Stretched over the whole summary, so it is one button to a screen reader and the keyboard;
      // no press nudge, as a translated button would pull the stretch back mid-click.
      className="after:absolute after:inset-0 after:rounded-xl active:translate-none!"
    >
      {children}
      {expanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
    </Button>
  );
}

/** The settings across the page's width, laid out by its own width: stacked on phones, each
 * group's fields side by side on wide screens. Kept mounted while folded, so what is typed in it
 * stays. */
export function SettingsPanel({
  ref,
  id,
  label,
  hidden,
  onFocus,
  children,
}: {
  ref: Ref<HTMLElement>;
  id: string;
  label: string;
  hidden: boolean;
  onFocus: () => void;
  children: ReactNode;
}) {
  return (
    <section
      ref={ref}
      id={id}
      aria-label={label}
      hidden={hidden}
      onFocus={onFocus}
      className="@container flex flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
    >
      {children}
    </section>
  );
}

/** Start, swap, destination and the places to pass. On wide screens the places, which grow a
 * row each, take two rows; the second is the flexible one, so they never push the others down,
 * and has no gap above it, so with no places the search lines up with the others. */
export function SettingsPlaces({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)] @4xl:grid-rows-[auto_1fr] @4xl:items-end @4xl:gap-y-0">
      {children}
    </div>
  );
}

export function SettingsVias({ children }: { children: ReactNode }) {
  return <div className="@4xl:row-span-2">{children}</div>;
}

/** Departure, spacing, the hours driven each day and the buttons. On wide screens the hours,
 * which grow a row per day, take the last column's full height, and the buttons sit under the
 * other two; the second row is the flexible one, so the hours never stretch the first. */
export function SettingsOptions({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-4 @4xl:grid-cols-3 @4xl:grid-rows-[auto_1fr] @4xl:items-start @4xl:gap-x-6">
      {children}
    </div>
  );
}

export function SettingsDrive({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 @4xl:col-start-3 @4xl:row-span-2 @4xl:row-start-1">
      {children}
    </div>
  );
}

/** Under the places once they change: searching waits for a press, which this asks for there,
 * as the form's own Find button may be out of sight below. */
export function FindPrompt({
  message,
  label,
  onFind,
}: {
  message: string | null;
  label: string;
  onFind: () => void;
}) {
  // The live region stays in the page, empty, so a screen reader announces the message when it
  // fills in; the button sits outside it, so it isn't read as part of the message.
  return (
    <div
      className={
        message
          ? "flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary/10 py-2 pr-2 pl-3 text-sm"
          : "sr-only"
      }
    >
      <p role="status" className="flex items-center gap-2">
        {message && <Info aria-hidden="true" className="size-4 shrink-0 text-primary" />}
        {message}
      </p>
      {message && (
        <Button size="sm" onClick={onFind}>
          <Search aria-hidden="true" />
          {label}
        </Button>
      )}
    </div>
  );
}

export function SettingsActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 @4xl:col-span-2">{children}</div>;
}

/** Points up and down while the places are stacked, left and right once they sit side by side. */
export function SwapButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="-my-2 flex justify-center @4xl:my-0">
      <Button variant="outline" size="icon-sm" aria-label={label} title={label} onClick={onClick}>
        <ArrowDownUp aria-hidden="true" className="@4xl:hidden" />
        <ArrowLeftRight aria-hidden="true" className="hidden @4xl:block" />
      </Button>
    </div>
  );
}

export function SettingRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">{children}</div>;
}

const LABEL =
  "w-full text-2xs font-medium tracking-wider text-muted-foreground uppercase sm:text-xs";

export function SettingLabel({
  id,
  htmlFor,
  children,
}: {
  id?: string;
  htmlFor?: string;
  children: string;
}) {
  return htmlFor ? (
    <label htmlFor={htmlFor} className={LABEL}>
      {children}
    </label>
  ) : (
    <span id={id} className={LABEL}>
      {children}
    </span>
  );
}

export function DepartureToggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: string;
}) {
  return (
    <label className="flex w-full items-center gap-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      {children}
    </label>
  );
}

export function DepartureInput({
  id,
  value,
  min,
  max,
  hintId,
  onChange,
  onBlur,
  onFocus,
  onClick,
}: {
  id: string;
  value: string;
  min: string;
  max: string;
  hintId: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  onFocus: (event: FocusEvent<HTMLInputElement>) => void;
  onClick: (event: MouseEvent<HTMLInputElement>) => void;
}) {
  return (
    <input
      id={id}
      type="datetime-local"
      step={900}
      value={value}
      min={min}
      max={max}
      aria-describedby={hintId}
      onChange={onChange}
      onBlur={onBlur}
      onFocus={onFocus}
      onClick={onClick}
      className="h-9 w-full rounded-lg bg-secondary px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    />
  );
}

/** A live region: render it, empty, with the field, so a screen reader announces a hint as it
 * appears. */
export function DepartureHint({ id, children }: { id: string; children: string | null }) {
  return (
    <span
      id={id}
      role="status"
      className={cn("text-xs text-destructive", children ? "basis-full" : "sr-only")}
    >
      {children}
    </span>
  );
}

export function SpacingSlider({
  value,
  min,
  max,
  step,
  labelledBy,
  onChange,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  labelledBy: string;
  onChange: (value: number | readonly number[]) => void;
  onCommit: (value: number | readonly number[]) => void;
}) {
  // Sized from this wrapper: a width class on the slider loses to its own w-full.
  return (
    <span className="min-w-0 flex-1">
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        aria-labelledby={labelledBy}
        onValueChange={onChange}
        onValueCommitted={onCommit}
      />
    </span>
  );
}

export function SpacingValue({ children }: { children: string }) {
  return (
    <span className="w-16 text-right font-mono text-sm font-medium tabular-nums">{children}</span>
  );
}

export function FindButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button size="lg" disabled={disabled} onClick={onClick}>
      <Search aria-hidden="true" />
      {children}
    </Button>
  );
}

export function StartOverButton({
  onClick,
  refusedId,
  children,
}: {
  onClick: () => void;
  /** The note saying why it is off, when it is. */
  refusedId: string | null;
  children: string;
}) {
  return (
    <Button
      variant="ghost"
      // Focusable while off, unlike `disabled`, so a screen reader reads the note saying why.
      aria-disabled={refusedId !== null}
      aria-describedby={refusedId ?? undefined}
      onClick={refusedId === null ? onClick : undefined}
      className="aria-disabled:opacity-50 aria-disabled:hover:bg-transparent"
    >
      <RotateCcw aria-hidden="true" />
      {children}
    </Button>
  );
}
