import { Globe, MapPin } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ForecastView } from "@/forecast/forecast-workspace.helpers";
import { Slider } from "@/shared/ui/slider";
import { cn } from "@/shared/utils";

export function ControlsBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4 border-b bg-card px-4 py-4 sm:px-6">{children}</div>;
}

export function TitleRow({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-3">{children}</div>;
}

export function TitleBlock({ children }: { children: ReactNode }) {
  return <div className="min-w-0 flex-1">{children}</div>;
}

export function ViewTitle({ children }: { children: string }) {
  return <h1 className="truncate text-base font-semibold tracking-tight sm:text-xl">{children}</h1>;
}

export function ViewSubtitle({ children }: { children: string }) {
  return <p className="truncate text-xs text-muted-foreground">{children}</p>;
}

export function ControlsRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      {children}
    </div>
  );
}

export function ViewNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav
      aria-label={label}
      className="grid grid-cols-2 gap-2 rounded-xl border bg-secondary/50 p-1.5 sm:w-fit"
    >
      {children}
    </nav>
  );
}

const VIEW_ICONS = { compare: Globe, city: MapPin } satisfies Record<ForecastView, unknown>;

export function ViewLink({
  href,
  view,
  current,
  children,
}: {
  href: string;
  view: ForecastView;
  current: boolean;
  children: string;
}) {
  const Icon = VIEW_ICONS[view];
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors sm:px-5",
        current
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {children}
    </Link>
  );
}

export function DaysControl({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-2 sm:gap-3">{children}</div>;
}

export function DaysLabel({ id, children }: { id: string; children: string }) {
  return (
    <span
      id={id}
      className="text-[10px] font-medium tracking-wider whitespace-nowrap text-muted-foreground uppercase sm:text-xs"
    >
      {children}
    </span>
  );
}

export function DaysSlider({
  value,
  min,
  max,
  labelledBy,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  labelledBy: string;
  onChange: (value: number | readonly number[]) => void;
}) {
  // The slider fills its parent, so the width is set here: a width class on the slider itself
  // loses to its own w-full, as cn joins classes without resolving conflicts.
  return (
    <span className="w-24 shrink-0 sm:w-36">
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={1}
        aria-labelledby={labelledBy}
        onValueChange={onChange}
      />
    </span>
  );
}

export function DaysValue({ children }: { children: string }) {
  return (
    <span className="w-8 text-right font-mono text-sm font-medium tabular-nums sm:w-12">
      {children}
    </span>
  );
}
