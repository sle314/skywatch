import type { ReactNode } from "react";
import {
  ChanceText,
  ConditionIconBox,
  ConditionIconInline,
  TemperatureText,
} from "@/forecast/weather-marks.style";
import type { ChanceLevel, ConditionKind } from "@/weather/conditions";

/** The icon for a kind of weather, on a tinted square or inline with text. */
export function ConditionIcon({ kind, boxed = false }: { kind: ConditionKind; boxed?: boolean }) {
  return boxed ? <ConditionIconBox kind={kind} /> : <ConditionIconInline kind={kind} />;
}

/** A temperature, coloured from cold to hot. */
export function Temperature({
  band,
  size = "plain",
  children,
}: {
  band: number;
  size?: "sm" | "md" | "lg" | "plain";
  children: ReactNode;
}) {
  return (
    <TemperatureText band={band} size={size}>
      {children}
    </TemperatureText>
  );
}

/** A chance of rain, stronger the likelier. */
export function Chance({ level, children }: { level: ChanceLevel; children: ReactNode }) {
  return <ChanceText level={level}>{children}</ChanceText>;
}
