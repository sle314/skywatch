import type { ReactNode } from "react";
import type { ChanceLevel, ConditionKind } from "@/weather/conditions";
import type { Highlight } from "@/weather/highlights";
import {
  ChanceText,
  ConditionIconBox,
  ConditionIconInline,
  FoundHighlightText,
  HourMarkText,
  TemperatureText,
} from "@/weather/weather-marks.style";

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

/** An hour picked out on a day, such as when a trip gets there. */
export function HourMarkTag({ children }: { children: string }) {
  return <HourMarkText>{children}</HourMarkText>;
}

/** The kinds of weather watched for that were found, by icon, read out after `lead`;
 * `iconsOnly` keeps the words for screen readers alone where room is short. */
export function FoundHighlight({
  lead,
  types,
  iconsOnly = false,
  children,
}: {
  lead: string;
  types: readonly Highlight[];
  iconsOnly?: boolean;
  children: string;
}) {
  return (
    <FoundHighlightText lead={lead} types={types} iconsOnly={iconsOnly}>
      {children}
    </FoundHighlightText>
  );
}
