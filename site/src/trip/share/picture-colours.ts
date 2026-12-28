import type { ConditionKind } from "@/weather/conditions";
import type { BANDS } from "@/weather/weather-looks";

// A canvas can't read Tailwind classes, and not every browser's canvas takes `oklch`, so the
// picture keeps the light theme's colours as hex, each converted from the page's own (Tailwind
// 4) colour.

export const PICTURE_HEX = {
  background: "#f7fafe",
  card: "#ffffff",
  text: "#101826",
  muted: "#5a6a80",
  primary: "#0267c7",
  highlight: "#c10007",
  border: "#d8e3ee",
  temperature: "#d2561a",
  rain: "#257de0",
} as const;

/** `BANDS`' light colours, coldest to hottest. */
export const BAND_HEX = [
  "#7f22fe",
  "#155dfc",
  "#00a6f4",
  "#00b8db",
  "#00bba7",
  "#00bc7d",
  "#00a63e",
  "#fe9a00",
  "#ff6900",
  "#e7000b",
] as const satisfies { length: (typeof BANDS)["length"] };

/** `LOOKS`' light icon colours. */
export const KIND_HEX: Record<ConditionKind, string> = {
  snow: "#00a6f4",
  storm: "#fe9a00",
  heavyRain: "#155dfc",
  rain: "#51a2ff",
  drizzle: "#51a2ff",
  fog: "#90a1b9",
  overcast: "#90a1b9",
  partlyCloudy: "#62748e",
  mainlyClear: "#ffb900",
  clear: "#ffb900",
};
