import {
  CloudFog,
  CloudRain,
  type LucideIcon,
  Snowflake,
  ThermometerSnowflake,
  ThermometerSun,
  Wind,
} from "lucide-react";
import type { Highlight } from "@/weather/highlights";
import { LOOKS } from "@/weather/weather-looks";

// The weather's own colours where a condition has one: the warning colour is kept for where the
// weather was found, not for telling its kinds apart.
const ICONS: Record<Highlight, { icon: LucideIcon; color: string }> = {
  rain: { icon: CloudRain, color: LOOKS.rain.color },
  snow: { icon: Snowflake, color: LOOKS.snow.color },
  ice: { icon: ThermometerSnowflake, color: LOOKS.snow.color },
  wind: { icon: Wind, color: "text-muted-foreground" },
  fog: { icon: CloudFog, color: LOOKS.fog.color },
  heat: { icon: ThermometerSun, color: "text-orange-500" },
};

/** A kind of weather to watch for, by the same icon wherever it is shown: in the warning colour
 * where the weather was found, so each kind found reads at a glance. */
export function HighlightIcon({ type, found = false }: { type: Highlight; found?: boolean }) {
  const { icon: Icon, color } = ICONS[type];
  return (
    <Icon aria-hidden="true" className={`size-3.5 shrink-0 ${found ? "text-highlight" : color}`} />
  );
}
