import type { City } from "@/weather/types";

// A trip's settings live in the address, so a trip can be bookmarked and shared:
// ?from=Zagreb,Croatia,45.81444,15.97798&to=…&via=…&depart=2026-12-20T08:00&spacing=50&route=1

export const SPACING_KM = { min: 25, max: 200, step: 25, default: 50 } as const;

export interface TripSettings {
  from: City | null;
  via: City | null;
  to: City | null;
  /** Local wall time where the viewer is, "2026-12-20T08:00"; null for the next full hour. */
  depart: string | null;
  spacing: number;
  /** Which of the routes found is chosen, 0 for the first. */
  route: number;
}

interface Params {
  get(name: string): string | null;
}

const coordinate = (value: number) => String(Math.round(value * 100_000) / 100_000);

/** "Zagreb,Croatia,45.81444,15.97798": the numbers are read from the end, so a name may hold
 * commas. */
export function placeParam(place: City): string {
  return [place.name, place.country, coordinate(place.latitude), coordinate(place.longitude)].join(
    ",",
  );
}

// Number("") is 0, so a blank coordinate would otherwise land on the equator or the meridian.
const numberOf = (text: string | undefined) => (text?.trim() ? Number(text) : Number.NaN);

export function parsePlace(value: string | null): City | null {
  if (!value) return null;
  const parts = value.split(",");
  if (parts.length < 4) return null;
  const longitude = numberOf(parts.at(-1));
  const latitude = numberOf(parts.at(-2));
  const country = parts.at(-3) ?? "";
  const name = parts.slice(0, -3).join(",").trim();
  // NaN fails both comparisons.
  const onEarth = Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  if (!name || !onEarth) return null;
  return { id: `${latitude}-${longitude}`, name, country: country.trim(), latitude, longitude };
}

const DEPART = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function wholeNumber(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  return Number(value);
}

function spacingOf(value: string | null): number {
  const km = wholeNumber(value);
  if (km === null) return SPACING_KM.default;
  const stepped = Math.round(km / SPACING_KM.step) * SPACING_KM.step;
  return Math.min(SPACING_KM.max, Math.max(SPACING_KM.min, stepped));
}

export function parseTrip(params: Params): TripSettings {
  const depart = params.get("depart");
  return {
    from: parsePlace(params.get("from")),
    via: parsePlace(params.get("via")),
    to: parsePlace(params.get("to")),
    depart: depart && DEPART.test(depart) ? depart : null,
    spacing: spacingOf(params.get("spacing")),
    route: wholeNumber(params.get("route")) ?? 0,
  };
}

/** The query string for the settings, without the leading "?"; defaults are left out. */
export function tripQuery(settings: TripSettings): string {
  const params = new URLSearchParams();
  if (settings.from) params.set("from", placeParam(settings.from));
  if (settings.via) params.set("via", placeParam(settings.via));
  if (settings.to) params.set("to", placeParam(settings.to));
  if (settings.depart) params.set("depart", settings.depart);
  if (settings.spacing !== SPACING_KM.default) params.set("spacing", String(settings.spacing));
  if (settings.route > 0) params.set("route", String(settings.route));
  return params.toString();
}

const two = (value: number) => String(value).padStart(2, "0");

/** The next full hour after `now`, as local wall time, e.g. "2026-12-19T10:00". */
export function nextFullHour(now: Date): string {
  const next = new Date(now);
  next.setMinutes(0, 0, 0);
  next.setHours(next.getHours() + 1);
  return `${next.getFullYear()}-${two(next.getMonth() + 1)}-${two(next.getDate())}T${two(next.getHours())}:00`;
}

/** The instant a local wall time stands for where the viewer is, or null when it isn't one. */
export function departureInstant(depart: string): number | null {
  if (!DEPART.test(depart)) return null;
  // Without an offset, a date-time string is read as local time.
  const instant = new Date(depart).getTime();
  return Number.isNaN(instant) ? null : instant;
}
