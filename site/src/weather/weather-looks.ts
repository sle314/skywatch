import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  type LucideIcon,
  Snowflake,
  Sun,
} from "lucide-react";
import type { ChanceLevel, ConditionKind } from "@/weather/conditions";

// Class lookups shared by the style files that colour weather.

export const LOOKS: Record<ConditionKind, { icon: LucideIcon; color: string; tint: string }> = {
  snow: { icon: Snowflake, color: "text-sky-500", tint: "bg-sky-500/10" },
  storm: { icon: CloudLightning, color: "text-amber-500", tint: "bg-amber-500/10" },
  heavyRain: { icon: CloudRain, color: "text-blue-600 dark:text-blue-400", tint: "bg-blue-500/10" },
  rain: { icon: CloudRain, color: "text-blue-400", tint: "bg-blue-400/10" },
  drizzle: { icon: CloudDrizzle, color: "text-blue-400", tint: "bg-blue-400/10" },
  fog: { icon: CloudFog, color: "text-slate-400", tint: "bg-slate-400/10" },
  overcast: { icon: Cloud, color: "text-slate-400", tint: "bg-slate-400/10" },
  partlyCloudy: { icon: CloudSun, color: "text-slate-500 dark:text-slate-400", tint: "" },
  mainlyClear: { icon: CloudSun, color: "text-amber-400", tint: "" },
  clear: { icon: Sun, color: "text-amber-400", tint: "bg-amber-400/10" },
};

/** Coldest to hottest, matching `temperatureBand`. */
export const BANDS = [
  "text-violet-600 dark:text-violet-400",
  "text-blue-600 dark:text-blue-400",
  "text-sky-500",
  "text-cyan-500",
  "text-teal-500",
  "text-emerald-500",
  "text-green-600 dark:text-green-500",
  "text-amber-500",
  "text-orange-500",
  "text-red-600 dark:text-red-500",
] as const;

export const CHANCES: Record<ChanceLevel, string> = {
  high: "text-blue-600 font-semibold dark:text-blue-400",
  medium: "text-blue-500",
  low: "text-blue-400",
  none: "text-muted-foreground",
};

/** The faint background a wet or stormy hour gets. */
const WASHES: Partial<Record<ConditionKind, string>> = {
  snow: "bg-sky-500/5",
  heavyRain: "bg-blue-500/5",
  rain: "bg-blue-400/5",
  drizzle: "bg-blue-400/5",
  storm: "bg-amber-500/5",
};

export const washOf = (kind: ConditionKind) => WASHES[kind] ?? "";
