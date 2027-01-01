import type { ReactNode } from "react";
import { cn } from "@/shared/utils";
import type { ChanceLevel, ConditionKind } from "@/weather/conditions";
import { HighlightIcon } from "@/weather/highlight-icon.style";
import type { Highlight } from "@/weather/highlights";
import { BANDS, CHANCES, LOOKS } from "@/weather/weather-looks";

export function ConditionIconBox({ kind }: { kind: ConditionKind }) {
  const { icon: Icon, color, tint } = LOOKS[kind];
  return (
    <span className={cn("mx-auto mb-2 flex size-8 items-center justify-center rounded-lg", tint)}>
      <Icon aria-hidden="true" className={cn("size-5", color)} />
    </span>
  );
}

export function ConditionIconInline({ kind }: { kind: ConditionKind }) {
  const { icon: Icon, color } = LOOKS[kind];
  return <Icon aria-hidden="true" className={cn("size-4 shrink-0", color)} />;
}

const SIZES = {
  sm: "text-xs font-semibold",
  md: "text-base font-semibold",
  lg: "text-lg font-semibold tracking-tight",
  plain: "",
};

export function TemperatureText({
  band,
  size,
  children,
}: {
  band: number;
  size: keyof typeof SIZES;
  children: ReactNode;
}) {
  return <span className={cn("font-mono tabular-nums", SIZES[size], BANDS[band])}>{children}</span>;
}

export function ChanceText({ level, children }: { level: ChanceLevel; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-0.5", CHANCES[level])}>{children}</span>;
}

export function HourMarkText({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-2xs font-semibold whitespace-nowrap text-primary-foreground">
      {children}
    </span>
  );
}

export function FoundHighlightText({
  lead,
  types,
  iconsOnly,
  children,
}: {
  lead: string;
  types: readonly Highlight[];
  iconsOnly: boolean;
  children: string;
}) {
  return (
    <span data-highlight className="flex items-center gap-1 font-medium text-highlight">
      {types.map((type) => (
        <HighlightIcon key={type} type={type} found />
      ))}
      <span className="sr-only">{lead}</span>
      <span className={iconsOnly ? "sr-only" : undefined}>{children}</span>
    </span>
  );
}
