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
export const HIGHLIGHT_LOOKS: Record<Highlight, { icon: LucideIcon; color: string }> = {
  rain: { icon: CloudRain, color: LOOKS.rain.color },
  snow: { icon: Snowflake, color: LOOKS.snow.color },
  ice: { icon: ThermometerSnowflake, color: LOOKS.snow.color },
  wind: { icon: Wind, color: "text-muted-foreground" },
  fog: { icon: CloudFog, color: LOOKS.fog.color },
  heat: { icon: ThermometerSun, color: "text-orange-500" },
};
