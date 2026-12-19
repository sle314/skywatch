import { ArrowDownUp, RotateCcw, Search } from "lucide-react";
import type { ChangeEvent, ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Slider } from "@/shared/ui/slider";

export function SettingsPanel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 lg:sticky lg:top-6"
    >
      {children}
    </section>
  );
}

export function SwapButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="-my-2 flex justify-center">
      <Button variant="outline" size="icon-sm" aria-label={label} title={label} onClick={onClick}>
        <ArrowDownUp aria-hidden="true" />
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
