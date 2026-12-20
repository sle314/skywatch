import { ArrowDownUp, ArrowLeftRight, RotateCcw, Search } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Slider } from "@/shared/ui/slider";

/** The settings across the page's width, laid out by its own width: stacked on phones, each
 * group's fields side by side on wide screens. */
export function SettingsPanel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="@container flex flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
    >
      {children}
    </section>
  );
}

/** Start, swap, destination and the place to pass. */
export function SettingsPlaces({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)] @4xl:items-end">
      {children}
    </div>
  );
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
  return <div className="@4xl:col-start-3 @4xl:row-span-2 @4xl:row-start-1">{children}</div>;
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
  "w-full text-[10px] font-medium tracking-wider text-muted-foreground uppercase sm:text-xs";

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
  onChange,
  onBlur,
}: {
  id: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
}) {
  return (
    <input
      id={id}
      type="datetime-local"
      step={900}
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      className="h-9 w-full rounded-lg bg-secondary px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    />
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

export function StartOverButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button variant="ghost" onClick={onClick}>
      <RotateCcw aria-hidden="true" />
      {children}
    </Button>
  );
}
