import type { Translate } from "@/i18n";
import { clockTime, instantDay } from "@/i18n/format";
import type { TripSettings } from "@/trip/address/trip-url";

export type SummaryText = Translate<
  | "trip.summary"
  | "trip.summaryDeparture"
  | "trip.summaryUntimed"
  | "trip.summaryNonStop"
  | "trip.summaryNonStopLower"
  | "trip.summaryDrive"
  | "trip.summaryDriveThen"
  | "trip.summaryNights"
  | "trip.summarySpacing"
  | "trip.summaryUnsearched"
  | "trip.driveHours"
>;

/** "8 h a day", "4 h, 6 h, then 8 h a day", or null when driving without stops. */
function driveText(drive: number[], t: SummaryText): string | null {
  const hours = drive.map((value) => t("trip.driveHours", { hours: value }));
  const last = hours.at(-1);
  if (last === undefined) return null;
  return hours.length === 1
    ? t("trip.summaryDrive", { hours: last })
    : t("trip.summaryDriveThen", { hours: hours.slice(0, -1).join(", "), last });
}

/** The searched trip told in one line, for the settings folded once its routes are found:
 * "Zagreb → Lisbon · Sat, Dec 19, 10:00 · 8 h a day · a town every 50 km". `departure` is the
 * instant it leaves (the next full hour when none is pinned), `nights` how many chosen nights end
 * one of its days. */
export function tripSummary(
  settings: Pick<TripSettings, "from" | "vias" | "to" | "timed" | "drive" | "spacing">,
  departure: number,
  nights: number,
  t: SummaryText,
  timeZone?: string,
): string {
  const places = [settings.from, ...settings.vias, settings.to]
    .flatMap((place) => (place ? [place.name] : []))
    .join(" → ");
  const leaves = settings.timed
    ? t("trip.summaryDeparture", {
        day: instantDay(departure, timeZone),
        time: clockTime(departure, timeZone),
      })
    : t("trip.summaryUntimed");
  const hours = driveText(settings.drive, t);
  const drive =
    nights > 0
      ? t("trip.summaryNights", {
          count: nights,
          drive: hours ?? t("trip.summaryNonStopLower"),
        })
      : (hours ?? t("trip.summaryNonStop"));
  return t("trip.summary", {
    places,
    departure: leaves,
    drive,
    spacing: t("trip.summarySpacing", { km: settings.spacing }),
  });
}

/** The summary, saying so when the form holds places not searched yet: it still tells the trip
 * whose routes show. */
export function foldedSummary(summary: string, unsearched: boolean, t: SummaryText): string {
  return unsearched ? t("trip.summaryUnsearched", { summary }) : summary;
}
