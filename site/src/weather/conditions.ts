/** WMO weather codes as Open-Meteo reports them, sorted into what the interface shows. */

export const CONDITIONS = {
  0: "clear",
  1: "mainlyClear",
  2: "partlyCloudy",
  3: "overcast",
  45: "fog",
  48: "rimeFog",
  51: "lightDrizzle",
  53: "moderateDrizzle",
  55: "denseDrizzle",
  56: "freezingDrizzle",
  57: "denseFreezingDrizzle",
  61: "slightRain",
  63: "moderateRain",
  65: "heavyRain",
  66: "freezingRain",
  67: "heavyFreezingRain",
  71: "slightSnow",
  73: "moderateSnow",
  75: "heavySnow",
  77: "snowGrains",
  80: "slightShowers",
  81: "moderateShowers",
  82: "violentShowers",
  85: "slightSnowShowers",
  86: "heavySnowShowers",
  95: "thunderstorm",
  96: "thunderstormHail",
  99: "thunderstormHeavyHail",
} as const;

export type ConditionName = (typeof CONDITIONS)[keyof typeof CONDITIONS];

/** The message key naming a code, or null for a code the table doesn't know. */
export function conditionName(code: number): ConditionName | null {
  return code in CONDITIONS ? CONDITIONS[code as keyof typeof CONDITIONS] : null;
}

/** The look a condition gets: its icon and colour. */
export type ConditionKind =
  | "snow"
  | "storm"
  | "heavyRain"
  | "rain"
  | "drizzle"
  | "fog"
  | "overcast"
  | "partlyCloudy"
  | "mainlyClear"
  | "clear";

const KINDS: [ConditionKind, readonly number[]][] = [
  ["snow", [71, 73, 75, 77, 85, 86]],
  ["storm", [95, 96, 99]],
  ["heavyRain", [63, 65, 66, 67, 81, 82]],
  ["rain", [61, 80]],
  ["drizzle", [51, 53, 55, 56, 57]],
  ["fog", [45, 48]],
  ["overcast", [3]],
  ["partlyCloudy", [2]],
  ["mainlyClear", [1]],
];

export function conditionKind(code: number): ConditionKind {
  return KINDS.find(([, codes]) => codes.includes(code))?.[0] ?? "clear";
}

const WET: readonly ConditionKind[] = ["heavyRain", "rain", "drizzle"];

/** Which of snow, rain and storms any of the given codes brings. */
export function weatherTags(codes: readonly number[]) {
  const kinds = codes.map(conditionKind);
  return {
    snow: kinds.includes("snow"),
    rain: kinds.some((kind) => WET.includes(kind)),
    storm: kinds.includes("storm"),
  };
}

/** Upper bounds (°C) of the temperature bands, coldest first; anything warmer is the last band. */
const TEMPERATURE_BANDS = [-10, 0, 5, 10, 15, 20, 25, 30, 35] as const;

/** 0 (-10 °C or colder) to 9 (over 35 °C), for colouring temperatures. */
export function temperatureBand(celsius: number): number {
  const band = TEMPERATURE_BANDS.findIndex((upper) => celsius <= upper);
  return band === -1 ? TEMPERATURE_BANDS.length : band;
}

export type ChanceLevel = "none" | "low" | "medium" | "high";

export function precipitationLevel(probability: number): ChanceLevel {
  if (probability >= 70) return "high";
  if (probability >= 40) return "medium";
  if (probability >= 20) return "low";
  return "none";
}

export type UvLevel = "low" | "moderate" | "high";

export function uvLevel(index: number): UvLevel {
  if (index >= 6) return "high";
  if (index >= 3) return "moderate";
  return "low";
}

/** Freezing drizzle and freezing rain, which ice the road as snow does. */
export const FREEZING_CODES: readonly number[] = [56, 57, 66, 67];

/** Thunderstorms with hail, which share the thunderstorm's icon. */
export const HAIL_CODES: readonly number[] = [96, 99];

/** Gusts above this (km/h) are pointed out. */
export const STRONG_GUSTS = 50;

const COMPASS = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW",
] as const;

export type CompassPoint = (typeof COMPASS)[number];

/** The message key of the 16-point compass name for a direction in degrees. */
export function compassPoint(degrees: number): CompassPoint {
  const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % COMPASS.length;
  return COMPASS[index] ?? "N";
}
