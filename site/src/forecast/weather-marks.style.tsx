import type { ReactNode } from "react";
import { BANDS, CHANCES, LOOKS } from "@/forecast/weather-looks";
import { cn } from "@/shared/utils";
import type { ChanceLevel, ConditionKind } from "@/weather/conditions";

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
