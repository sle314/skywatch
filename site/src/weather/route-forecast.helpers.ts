import { DAY_MS, HOUR_MS } from "@/shared/clock";
import { placeKey, type Span, utcDays } from "@/weather/open-meteo.helpers";
import type { City, TimedWeather } from "@/weather/types";

type Place = Pick<City, "latitude" | "longitude">;

/** One request for the places that lack the same days. */
export interface MissingRequest<P extends Place> {
  places: P[];
  days: Span;
}

/**
 * The requests that fill in what `holds` lacks of `places` over `days`: each place asks the
 * first to last day it lacks in one go (fewer requests than one per gap, re-asking at most the
 * few held days between), grouped with the places that lack the same days, in the order given.
 * A place listed twice is asked once.
 */
export function missingRequests<P extends Place>(
  places: P[],
  days: Span,
  holds: (key: string, day: number) => boolean,
): MissingRequest<P>[] {
  const all = utcDays(days);
  const asked = new Set<string>();
  const groups = new Map<string, MissingRequest<P>>();
  for (const place of places) {
    const key = placeKey(place);
    if (asked.has(key)) continue;
    asked.add(key);
    const missing = all.filter((day) => !holds(key, day));
    const first = missing[0];
    const last = missing.at(-1);
    if (first === undefined || last === undefined) continue;
    const hull = { from: first, to: last + DAY_MS - HOUR_MS };
    const name = `${hull.from}/${hull.to}`;
    const group = groups.get(name);
    if (group) group.places.push(place);
    else groups.set(name, { places: [place], days: hull });
  }
  return [...groups.values()];
}

/** The hours within the UTC day starting at `day`. */
export const dayHours = (hours: TimedWeather[], day: number): TimedWeather[] =>
  hours.filter((hour) => hour.time >= day && hour.time < day + DAY_MS);
