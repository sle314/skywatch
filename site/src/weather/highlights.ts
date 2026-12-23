import {
  type ConditionKind,
  conditionKind,
  FREEZING_CODES,
  STRONG_GUSTS,
} from "@/weather/conditions";
import { rainAmount } from "@/weather/describe";
import type { TimedWeather } from "@/weather/types";

/** The kinds of weather a driver can ask to have pointed out along a route, in the order shown. */
export const HIGHLIGHTS = ["rain", "snow", "ice", "wind", "fog", "heat"] as const;

export type Highlight = (typeof HIGHLIGHTS)[number];

/** From this temperature (°C) a hot car tires its driver: the app's warmest band but one. */
export const HEAT_CELSIUS = 30;

/** At or below this (°C) rain can freeze on the road. */
export const FREEZING_CELSIUS = 0;

const RAIN: readonly ConditionKind[] = ["drizzle", "rain", "heavyRain", "storm"];

/** Fog that freezes on what it touches, the road included. */
const RIME_FOG_CODE = 48;

/** The wind an hour brings past `STRONG_GUSTS`, by its gusts when they are, else by its sustained
 * speed (gusts can be missing, or forecast below the wind itself); null when neither is. */
export function strongWind(
  weather: Pick<TimedWeather, "windSpeed" | "windGusts">,
): { measure: "gusts" | "sustained"; speed: number } | null {
  if (weather.windGusts !== null && weather.windGusts > STRONG_GUSTS) {
    return { measure: "gusts", speed: weather.windGusts };
  }
  return weather.windSpeed > STRONG_GUSTS
    ? { measure: "sustained", speed: weather.windSpeed }
    : null;
}

/** Every kind of weather to watch for that an hour brings, in `HIGHLIGHTS` order. */
export function highlightsOf(
  weather: Pick<TimedWeather, "code" | "temperature" | "precipitation" | "windSpeed" | "windGusts">,
): Highlight[] {
  const kind = conditionKind(weather.code);
  // Rain also by the amount, so a stop the strip draws a rain bar for is never left unflagged.
  const wet =
    kind !== "snow" && weather.precipitation !== null && rainAmount(weather.precipitation) > 0;
  const matches: Record<Highlight, boolean> = {
    rain: RAIN.includes(kind) || wet,
    snow: kind === "snow",
    ice:
      FREEZING_CODES.includes(weather.code) ||
      weather.code === RIME_FOG_CODE ||
      (RAIN.includes(kind) && weather.temperature <= FREEZING_CELSIUS),
    wind: strongWind(weather) !== null,
    fog: kind === "fog",
    heat: weather.temperature >= HEAT_CELSIUS,
  };
  return HIGHLIGHTS.filter((type) => matches[type]);
}

/** The kinds a comma list names, in `HIGHLIGHTS` order, unknown and repeated names dropped. */
export function parseHighlights(text: string | null): Highlight[] {
  const named = new Set((text ?? "").split(",").map((each) => each.trim()));
  return HIGHLIGHTS.filter((type) => named.has(type));
}

/** The kinds as a comma list, as `parseHighlights` reads it. */
export const highlightsParam = (list: readonly Highlight[]) =>
  HIGHLIGHTS.filter((type) => list.includes(type)).join(",");
