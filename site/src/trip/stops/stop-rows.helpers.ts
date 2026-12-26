import type { TownMark, TownOpening } from "@/forecast/town-dialog.helpers";
import { clockTime, countryName } from "@/i18n/format";
import type { StopTimes } from "@/trip/days/timeline";
import {
  type HighlightView,
  highlightView,
  leavingView,
} from "@/trip/stops/highlight-view.helpers";
import { type Stop, weatherAt } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";
import { conditionKind } from "@/weather/conditions";
import { chanceMark, conditionText, rainText, temperatureMark } from "@/weather/describe";
import type { Highlight } from "@/weather/highlights";
import { placeKey, type Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

function weatherView(weather: TimedWeather, t: TripText) {
  return {
    kind: conditionKind(weather.code),
    condition: conditionText(weather.code, t),
    temperature: temperatureMark(weather.temperature, t),
    rain: weather.precipitation === null ? null : rainText(weather.precipitation, t),
    chance:
      weather.precipitationProbability === null
        ? null
        : chanceMark(weather.precipitationProbability, t),
    wind: t("day.speed", { value: weather.windSpeed }),
  };
}

const UNJUDGED: {
  beyondForecast: boolean;
  highlight: HighlightView | null;
  leavingHighlight: HighlightView | null;
} = { beyondForecast: false, highlight: null, leavingHighlight: null };

/** A stop's name, or "Km 255" for a km mark. */
export const stopName = (stop: Stop, t: TripText) =>
  stop.kind === "mark" ? t("trip.kmMark", { km: stop.km }) : stop.name;

/** "15:30 local" for an instant at a stop in `zone`, or null when its clock reads the same as
 * `timeZone`'s (the times shown) or its zone isn't known. */
export function localTimeText(
  at: number,
  zone: string | null,
  t: TripText,
  timeZone?: string,
): string | null {
  if (zone === null) return null;
  const local = clockTime(at, zone);
  return local === clockTime(at, timeZone) ? null : t("town.localTime", { time: local });
}

/** A stop's row's id, kept while the stop stays where it is though the stops before it change
 * (a night dropped plans them again): a town the route comes back past is listed again, further
 * on, so its id alone isn't unique. */
export const stopRowId = (stop: Stop) => `${stop.id}@${stop.km}`;

/**
 * The list of stops: where, how far, when the car gets there and the weather then. `times`
 * holds the instants, null without a departure, when the rows are the places alone. `forecast`
 * holds each stop's hours and the days they were asked over, or null while loading, and each
 * stop's zone, so a row whose clock reads otherwise than `timeZone`'s also gives its own. A row's
 * `highlight` tells the `ticked` weather at its arrival; a night's stop's `leavingHighlight`,
 * the weather when it is left the next morning, which belongs to the next day.
 */
export function stopRows(
  {
    stops,
    times,
    forecast,
    timeZone,
    ticked = [],
  }: {
    stops: Stop[];
    times: StopTimes | null;
    forecast: { days: Span; hours: TimedWeather[][]; zones?: (string | null)[] } | null;
    timeZone?: string;
    ticked?: readonly Highlight[];
  },
  t: TripText,
) {
  return stops.map((stop, index) => {
    const name = stopName(stop, t);
    const zone = forecast?.zones?.[index] ?? null;
    const arrival = times?.arrivals[index];
    const place = {
      id: stopRowId(stop),
      index,
      chosen:
        stop.kind === "start" ||
        stop.kind === "via" ||
        stop.kind === "end" ||
        stop.kind === "night",
      name,
      townLabel: t("town.forecastFor", { place: name }),
      country: countryName(stop.countryCode),
      km: t("trip.kmFromStart", { km: stop.km }),
      zone,
      localTime: arrival === undefined ? null : localTimeText(arrival, zone, t, timeZone),
      altitude:
        stop.altitude === null
          ? null
          : {
              text: t("trip.altitude", { metres: stop.altitude }),
              label: t("trip.altitudeLabel", { metres: stop.altitude }),
            },
    };
    if (arrival === undefined) {
      return { ...place, time: null, weather: null, note: null, ...UNJUDGED };
    }
    const hours = forecast?.hours[index] ?? [];
    const at = forecast ? weatherAt(hours, arrival, forecast.days) : null;
    const leaves = times?.leaves[index];
    const leaving = forecast && leaves != null ? weatherAt(hours, leaves, forecast.days) : null;
    return {
      ...place,
      time: clockTime(arrival, timeZone),
      weather: at?.status === "found" ? weatherView(at.weather, t) : null,
      note: at && at.status !== "found" ? t(`trip.${at.status}`) : null,
      beyondForecast: at?.status === "beyond",
      highlight: at?.status === "found" ? highlightView(at.weather, ticked, t) : null,
      leavingHighlight:
        leaving?.status === "found"
          ? leavingView(highlightView(leaving.weather, ticked, t), t)
          : null,
    };
  });
}

export type StopRow = ReturnType<typeof stopRows>[number];

/** A stop opened in the town dialog: its forecast at its own spot, with when the car gets there
 * and, at a night's stop, leaves the next morning; the start is only left, and has no km or
 * arrival to tell. */
export function townOpening(
  stop: Stop,
  index: number,
  times: StopTimes | null,
  t: TripText,
  opener: HTMLElement | null,
): TownOpening {
  const arrival = times?.arrivals[index];
  const leaves = times?.leaves[index];
  const start = stop.kind === "start";
  const marks: TownMark[] = [];
  if (arrival !== undefined) marks.push({ kind: start ? "leave" : "arrive", at: arrival });
  if (leaves != null) marks.push({ kind: "leave", at: leaves });
  return {
    // Stop ids repeat across trips ("start", "km-255"), and the forecast is kept by id.
    place: {
      id: placeKey(stop),
      name: stopName(stop, t),
      country: countryName(stop.countryCode),
      latitude: stop.latitude,
      longitude: stop.longitude,
    },
    km: start ? null : stop.km,
    kmMark: stop.kind === "mark",
    timed: start ? null : times !== null,
    marks,
    date: null,
    reach: null,
    opener,
  };
}
