import { laterDate } from "@/i18n/format";
import { HOUR_MS } from "@/shared/clock";
import {
  DRIVE_HOURS,
  departureInstant,
  departureInWindow,
  departureWindow,
  nextFullHour,
  type TripSettings,
  tripQuery,
  tripSettings,
  wallTime,
} from "@/trip/address/trip-url";
import {
  type Comparison,
  columns,
  isFull,
  pinned,
  sameTrip,
} from "@/trip/comparison/comparison.helpers";

/** How far apart the Earlier, Later and hours-a-day buttons move a trip. */
const STEP_HOURS = 2;

const withSettings = (trip: string, change: (settings: TripSettings) => Partial<TripSettings>) => {
  const settings = tripSettings(trip);
  return tripQuery({ ...settings, ...change(settings) });
};

/** The trip `days` days later at the same time of day, null without a departure. */
export function laterDays(trip: string, days: number): string | null {
  const { depart } = tripSettings(trip);
  if (!depart) return null;
  const [day, time] = depart.split("T");
  return day && time
    ? withSettings(trip, () => ({ depart: `${laterDate(day, days)}T${time}` }))
    : null;
}

/** The trip `hours` earlier (negative) or later, null without a departure. */
export function shiftedHours(trip: string, hours: number): string | null {
  const { depart } = tripSettings(trip);
  const instant = depart && departureInstant(depart);
  if (!instant) return null;
  return withSettings(trip, () => ({ depart: wallTime(new Date(instant + hours * HOUR_MS)) }));
}

/** Another route found for the same places, its nights kept and its own leaving times cleared. */
export const otherRoute = (trip: string, route: number) =>
  withSettings(trip, () => ({ route, leaveAt: [] }));

/** The hours a day choose where the nights fall. */
export const nightsByHours = (trip: string) =>
  withSettings(trip, (settings) => ({
    drive: settings.drive.length > 0 ? settings.drive : [DRIVE_HOURS.default],
    nights: [],
    leaveAt: [],
  }));

/** Every day `delta` hours more (or fewer), each within the hours a day allowed, fewer from 8
 * when it drove straight through (more than straight through is no different); its nights
 * cleared so the days really split anew. Null at the limit. */
export function withHours(trip: string, delta: number): string | null {
  const { drive } = tripSettings(trip);
  if (drive.length === 0 && delta > 0) return null;
  const clamp = (hours: number) => Math.min(DRIVE_HOURS.max, Math.max(DRIVE_HOURS.min, hours));
  const next = (drive.length > 0 ? drive : [DRIVE_HOURS.default]).map((hours) =>
    clamp(hours + delta),
  );
  if (next.every((hours, index) => hours === drive[index]) && next.length === drive.length) {
    return null;
  }
  return withSettings(trip, () => ({ drive: next, nights: [], leaveAt: [] }));
}

/** Driven straight through. */
export const withoutNights = (trip: string) =>
  withSettings(trip, () => ({ drive: [], nights: [], leaveAt: [] }));

export type QuickAdd =
  | "nextDay"
  | "nextTwoDays"
  | "earlier"
  | "later"
  | "otherRoutes"
  | "nightsByHours"
  | "fewerHours"
  | "moreHours"
  | "noNights"
  | "copy";

/** Why a quick add is off. */
export type QuickAddRefusal = "full" | "already" | "outsideWindow" | "noDeparture" | "hoursLimit";

/** A departure button never adds a trip already under way: from the next full hour on. */
const departureWindowFrom = (now: Date) => ({ ...departureWindow(now), min: nextFullHour(now) });

const DEPARTURE_ADDS = new Set<QuickAdd>(["nextDay", "nextTwoDays", "earlier", "later"]);

/** The first day after the trip no column holds yet, so pressed again it adds the next one. */
function nextDay(trip: string, held: string[], now: Date) {
  const window = departureWindowFrom(now);
  for (let days = 1; days <= DRIVE_HOURS.days; days++) {
    const later = laterDays(trip, days);
    if (later === null) return [];
    if (!departureInWindow(tripSettings(later).depart, window)) continue;
    if (!held.some((each) => sameTrip(each, later, now))) return [later];
  }
  return [];
}

/** The routes the route view offers for a trip, each another column here. */
const MAX_ROUTES = 3;

function build(add: QuickAdd, trip: string, held: string[], now: Date, routesFound: number) {
  const present = (each: string | null): each is string => each !== null;
  switch (add) {
    case "nextDay":
      return nextDay(trip, held, now);
    case "nextTwoDays":
      return [laterDays(trip, 1), laterDays(trip, 2)].filter(present);
    case "earlier":
      return [shiftedHours(trip, -STEP_HOURS)].filter(present);
    case "later":
      return [shiftedHours(trip, STEP_HOURS)].filter(present);
    case "otherRoutes": {
      const { route } = tripSettings(trip);
      const others = Array.from({ length: Math.min(routesFound, MAX_ROUTES) }, (_, index) => index);
      return others.filter((index) => index !== route).map((index) => otherRoute(trip, index));
    }
    case "nightsByHours":
      return [nightsByHours(trip)];
    case "fewerHours":
      return [withHours(trip, -STEP_HOURS)].filter(present);
    case "moreHours":
      return [withHours(trip, STEP_HOURS)].filter(present);
    case "noNights":
      return [withoutNights(trip)];
    case "copy":
      return [trip];
  }
}

/** The quick adds the trip shown offers, each with the trips it adds, pinned, or why it is off.
 * Other routes shows only when more than one route was found, Nights by hours only when the trip
 * has chosen nights. */
export function quickAdds(
  comparison: Comparison,
  selected: string,
  { now, routesFound }: { now: Date; routesFound: number },
) {
  const trip = pinned(selected, now);
  const settings = tripSettings(trip);
  const held = columns(comparison, selected).flatMap((column) =>
    column.trip === null ? [] : [column.trip],
  );
  const full = isFull(comparison, selected);
  const window = departureWindowFrom(now);
  const offered: QuickAdd[] = [
    "nextDay",
    "nextTwoDays",
    "earlier",
    "later",
    ...(routesFound > 1 ? (["otherRoutes"] as const) : []),
    ...(settings.nights.length > 0 ? (["nightsByHours"] as const) : []),
    "fewerHours",
    "moreHours",
    "noNights",
    "copy",
  ];
  return offered.map((add) => {
    const built = build(add, trip, held, now, routesFound);
    const departs = DEPARTURE_ADDS.has(add);
    const inWindow = departs
      ? built.filter((each) => departureInWindow(tripSettings(each).depart, window))
      : built;
    const trips =
      add === "copy"
        ? inWindow
        : inWindow.filter((each) => !held.some((one) => sameTrip(one, each, now)));
    const refused: QuickAddRefusal | null = full
      ? "full"
      : departs && !settings.timed
        ? "noDeparture"
        : departs && inWindow.length === 0
          ? "outsideWindow"
          : built.length === 0 && (add === "fewerHours" || add === "moreHours")
            ? "hoursLimit"
            : trips.length === 0
              ? "already"
              : null;
    return { add, trips: refused ? [] : trips, refused, copy: add === "copy" };
  });
}
