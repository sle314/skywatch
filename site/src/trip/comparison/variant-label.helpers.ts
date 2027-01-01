import type { Translate } from "@/i18n";
import { clockTime, instantDay, listText } from "@/i18n/format";
import { departureInstant, parseTrip, type TripSettings } from "@/trip/address/trip-url";
import { pinned } from "@/trip/comparison/comparison.helpers";

export type LabelText = Translate<
  | "trip.compare.label.places"
  | "trip.compare.label.via"
  | "trip.compare.label.noVias"
  | "trip.compare.label.noTimes"
  | "trip.compare.label.day"
  | "trip.compare.label.time"
  | "trip.compare.label.dayTime"
  | "trip.compare.label.noLeaveTimes"
  | "trip.compare.label.route"
  | "trip.compare.label.hours"
  | "trip.compare.label.noNights"
  | "trip.compare.label.nightsByHours"
  | "trip.compare.label.nightsAt"
  | "trip.compare.label.leaveTimes"
  | "trip.compare.label.spacing"
  | "trip.compare.label.more"
  | "trip.compare.label.same"
  | "trip.compare.label.base"
  | "trip.summaryDeparture"
>;

const settingsOf = (trip: string) => parseTrip(new URLSearchParams(trip));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const placeIds = ({ from, vias, to }: TripSettings) => [from?.id, ...vias.map((v) => v.id), to?.id];

const placesText = ({ from, to }: TripSettings, t: LabelText) =>
  t("trip.compare.label.places", { from: from?.name ?? "", to: to?.name ?? "" });

function departureText(settings: TripSettings, t: LabelText) {
  const instant = settings.depart ? departureInstant(settings.depart) : null;
  return instant === null
    ? null
    : t("trip.summaryDeparture", { day: instantDay(instant), time: clockTime(instant) });
}

/** What sets a trip apart from the base, in the order a reader looks for it. */
function differences(base: TripSettings, trip: TripSettings, t: LabelText): string[] {
  const found: string[] = [];
  if (!same(placeIds(base), placeIds(trip))) {
    const ends = base.from?.id === trip.from?.id && base.to?.id === trip.to?.id;
    found.push(
      !ends
        ? placesText(trip, t)
        : trip.vias.length > 0
          ? t("trip.compare.label.via", { places: listText(trip.vias.map((via) => via.name)) })
          : t("trip.compare.label.noVias"),
    );
  }
  if (base.timed && !trip.timed) found.push(t("trip.compare.label.noTimes"));
  const baseAt = base.timed && base.depart ? departureInstant(base.depart) : null;
  const tripAt = trip.timed && trip.depart ? departureInstant(trip.depart) : null;
  if (tripAt !== null) {
    const day = instantDay(tripAt);
    const time = clockTime(tripAt);
    const otherDay = baseAt === null || instantDay(baseAt) !== day;
    const otherTime = baseAt === null || clockTime(baseAt) !== time;
    if (otherDay && otherTime) found.push(t("trip.compare.label.dayTime", { day, time }));
    else if (otherDay) found.push(t("trip.compare.label.day", { day }));
    else if (otherTime) found.push(t("trip.compare.label.time", { time }));
  }
  if (base.route !== trip.route)
    found.push(t("trip.compare.label.route", { number: trip.route + 1 }));
  const straight = trip.drive.length === 0;
  if (!same(base.drive, trip.drive) && !straight) {
    found.push(t("trip.compare.label.hours", { hours: trip.drive.join("/") }));
  }
  if (!same(base.nights, trip.nights) || (straight && base.drive.length > 0)) {
    found.push(
      straight
        ? t("trip.compare.label.noNights")
        : trip.nights.length === 0
          ? t("trip.compare.label.nightsByHours")
          : t("trip.compare.label.nightsAt", {
              places: listText(trip.nights.map((night) => night.place.name)),
            }),
    );
  }
  const ownTimes = (settings: TripSettings) => settings.leaveAt.some((each) => each !== null);
  if (!same(base.leaveAt, trip.leaveAt) && (ownTimes(trip) || ownTimes(base))) {
    found.push(
      t(ownTimes(trip) ? "trip.compare.label.leaveTimes" : "trip.compare.label.noLeaveTimes"),
    );
  }
  if (base.spacing !== trip.spacing) {
    found.push(t("trip.compare.label.spacing", { km: trip.spacing }));
  }
  return found;
}

/** How a trip differs from column 1: its first two differences, then how many more, or "Same as
 * trip 1". */
export function variantLabel(base: string, trip: string, t: LabelText): string {
  const found = differences(settingsOf(base), settingsOf(trip), t);
  if (found.length === 0) return t("trip.compare.label.same");
  const shown = found.slice(0, 2).join(" · ");
  return found.length > 2
    ? t("trip.compare.label.more", { label: shown, count: found.length - 2 })
    : shown;
}

/** Column 1's label: its departure, or its places when untimed; with its places first when any
 * other column goes elsewhere. */
export function baseLabel(base: string, others: readonly string[], t: LabelText): string {
  const settings = settingsOf(base);
  const departure = settings.timed ? departureText(settings, t) : null;
  const elsewhere = others.some((other) => !same(placeIds(settingsOf(other)), placeIds(settings)));
  const places = placesText(settings, t);
  if (!departure) return places;
  return elsewhere ? t("trip.compare.label.base", { places, departure }) : departure;
}

/** Every column's label, relative to the first column holding a trip, so Select doesn't change
 * them; null for the empty column. Each trip is pinned first, so one leaving at the next full hour
 * reads by its hour. */
export function columnLabels(shown: readonly (string | null)[], now: Date, t: LabelText) {
  const trips = shown.map((trip) => (trip === null ? null : pinned(trip, now)));
  const baseAt = trips.findIndex((trip) => trip !== null);
  const base = trips[baseAt];
  if (base === undefined || base === null) return trips.map(() => null);
  const others = trips.filter((trip, index): trip is string => trip !== null && index !== baseAt);
  return trips.map((trip, index) =>
    trip === null
      ? null
      : index === baseAt
        ? baseLabel(base, others, t)
        : variantLabel(base, trip, t),
  );
}
