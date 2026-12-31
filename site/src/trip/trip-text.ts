import type { Translate } from "@/i18n";
import type { RoutingError, TownsSource } from "@/routing/types";
import type { RowField } from "@/trip/stops/row-fields";
import type { ConditionText } from "@/weather/describe";
import type { Highlight } from "@/weather/highlights";

export type TripText = ConditionText &
  Translate<
    | "trip.title"
    | "trip.departureOutside"
    | "trip.departureIncomplete"
    | "trip.subtitle"
    | "trip.clear"
    | "trip.change"
    | "trip.spacingValue"
    | "trip.needPlaces"
    | "trip.notSearched"
    | "trip.routeName"
    | "trip.distance"
    | "trip.durationHours"
    | "trip.durationMinutes"
    | "trip.roads"
    | "trip.noRoads"
    | `trip.${RoutingError}`
    | "trip.stops"
    | "trip.stopsSummary"
    | "trip.kmMark"
    | "town.forecastFor"
    | "trip.kmFromStart"
    | `trip.rowFieldLabels.${RowField}`
    | "trip.detailsCountry"
    | "trip.detailsToday"
    | "trip.detailsFromStart"
    | "trip.rowFromStart"
    | "trip.detailsCondition"
    | "trip.detailsRain"
    | "trip.detailsZone"
    | "trip.detailsAltitude"
    | "trip.detailsChance"
    | "trip.detailsWind"
    | "trip.beyond"
    | "trip.past"
    | "trip.missing"
    | "trip.timesIn"
    | "trip.timesLocal"
    | "trip.zoneUnknown"
    | "trip.zoneUnknownShort"
    | "trip.otherZoneShort"
    | "trip.yourZone"
    | "trip.timeAtOrigin"
    | "trip.otherZone"
    | "trip.arrivesOtherZone"
    | "trip.nonStop"
    | "trip.nonStopBreaks"
    | "trip.breaksNote"
    | "trip.drivingDay"
    | "trip.dayHeading"
    | "trip.dayRoute"
    | "trip.dayDrive"
    | "trip.dayDriveBreaks"
    | "trip.dayTimes"
    | "trip.dayArrives"
    | "trip.dayLeavesAt"
    | "trip.sleepIn"
    | "trip.sleepBooking"
    | "trip.sleepMaps"
    | "trip.sleepAirbnb"
    | "trip.sleepLinkLabel"
    | "trip.sleepMapsQuery"
    | "trip.altitude"
    | "trip.dayStops"
    | "trip.dayHoursOn"
    | "trip.dayHoursOnAndAfter"
    | "trip.dayHoursEvery"
    | "trip.dayHoursEveryFrom"
    | "trip.dayHoursAsLast"
    | "trip.dayHoursUnit"
    | "trip.dayHoursUnitEvery"
    | "trip.dayHoursNonStop"
    | "trip.nightIn"
    | "trip.nightInLeaves"
    | "trip.driveNote"
    | "trip.nightsDriveNote"
    | "trip.nightsNonStop"
    | "trip.nightOffRoute"
    | "trip.nightChoose"
    | "trip.sleepElsewhereInstead"
    | "trip.sleepElsewhereNear"
    | "trip.nightChosen"
    | "trip.removeNight"
    | "trip.longDay"
    | "trip.joinDayBack"
    | "trip.joinDayBackText"
    | "trip.joinDayTooLong"
    | "trip.moveBack"
    | `trip.highlight.${Highlight}`
    | `trip.highlightRow.${Highlight | "windSustained"}`
    | "trip.highlightLeaving"
    | `trip.highlightCount.${Highlight}`
    | "trip.highlightCountUntil"
    | "trip.highlightUntil"
    | "trip.driveEndsAt"
    | "trip.driveDayHoursChosen"
    | "trip.nightAtStart"
    | "trip.nightAtEnd"
    | "trip.driveHours"
    | "day.degrees"
    | "day.percent"
    | "day.speed"
    | "day.millimetres"
  >;

/** "25 h 40 min", or "40 min" under an hour. */
export function durationText(seconds: number, t: TripText): string {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0
    ? t("trip.durationHours", { hours, minutes: minutes % 60 })
    : t("trip.durationMinutes", { minutes });
}

/** The credit each town source's licence asks for wherever its names are shown: GeoNames' CC BY
 * 4.0 and OpenStreetMap's ODbL. */
export const TOWNS_CREDITS = {
  geonames: { message: "creditGeoNames", href: "https://www.geonames.org/" },
  openstreetmap: {
    message: "creditOpenStreetMap",
    href: "https://www.openstreetmap.org/copyright",
  },
} as const satisfies Record<TownsSource, { message: string; href: string }>;
