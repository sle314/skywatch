import type { RoutePoint } from "@/routing/types";
import { dayStrips, missingStrips, type StripText } from "@/trip/days/day-strip.helpers";
import type { StopTimes, TimelineStop } from "@/trip/days/timeline";
import { tripDays } from "@/trip/days/trip-days.helpers";
import type { RowChoice } from "@/trip/stops/row-fields";
import { rowView } from "@/trip/stops/row-view.helpers";
import { stopRows } from "@/trip/stops/stop-rows.helpers";
import type { Stop } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";
import type { Highlight } from "@/weather/highlights";
import type { Span } from "@/weather/open-meteo.helpers";
import type { TimedWeather } from "@/weather/types";

export interface StopDaysInput {
  stops: Stop[] | null;
  timeline: TimelineStop[];
  times: StopTimes | null;
  weather: { days: Span; hours: TimedWeather[][] } | null;
  /** The hours per day as shown. */
  drive: number[];
  nightStops: number[];
  canAddNight: boolean;
  leaveAt: readonly (string | null)[];
  road: RoutePoint[];
  ticked: readonly Highlight[];
  /** Which parts of a row its line shows, the rest waiting in its details. */
  rowChoice: RowChoice;
  timeZone: string;
}

/** The stop list's rows and the days of driving they are listed in, each with its weather strip. */
export function stopDaysView(input: StopDaysInput, t: TripText & StripText) {
  const { stops, timeline, times, weather, ticked, timeZone } = input;
  const rows = stops ? stopRows({ stops, times, forecast: weather, timeZone, ticked }, t) : [];
  const drivingDays = stops
    ? tripDays(
        {
          stops,
          timeline,
          times,
          rows,
          drive: input.drive,
          nights: input.nightStops,
          canChoose: input.canAddNight,
          timeZone,
          leaveAt: input.leaveAt,
          points: input.road,
        },
        t,
      )
    : [];
  // Each day's strip, in the same order as the days; a trip without a departure has none, as its
  // rows show no weather.
  const strips =
    stops && times && weather
      ? dayStrips(
          stops,
          timeline,
          times,
          weather,
          t,
          ticked,
          rows.map((row) => row.zone),
          // As the rows tell a town's time by the start's clock while its own zone isn't known.
          rows[0]?.zone ?? timeZone,
        )
      : null;
  // A day the forecast doesn't reach keeps a strip's place, saying so, in line with its neighbours.
  const stripsMissing =
    strips && times && weather ? missingStrips(strips, timeline, times, weather.days, t) : null;
  const days = drivingDays.map((day, index) => ({
    ...day,
    rows: day.rows.map((row) => ({ ...row, view: rowView(row, input.rowChoice, t) })),
    strip: strips?.[index] ?? null,
    stripMissing: stripsMissing?.[index] ?? null,
    stripWatching: ticked.length > 0,
  }));
  return { rows, days };
}

/** A row of the stop list, with what its line shows and its details. */
export type ListedRow = ReturnType<typeof stopDaysView>["days"][number]["rows"][number];
