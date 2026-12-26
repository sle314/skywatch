import { listText, sentenceCase } from "@/i18n/format";
import type { Loaded } from "@/shared/loaded.helpers";
import type { TripText } from "@/trip/trip-workspace.helpers";
import { HIGHLIGHTS, type Highlight, highlightsOf, strongWind } from "@/weather/highlights";
import type { TimedWeather } from "@/weather/types";

/** What a stop's weather brings of the kinds ticked, as one sentence ("Rain and strong wind
 * (gusts 65 km/h)"), or null when it brings none of them. */
export function highlightView(weather: TimedWeather, ticked: readonly Highlight[], t: TripText) {
  const types = highlightsOf(weather).filter((type) => ticked.includes(type));
  if (types.length === 0) return null;
  const words = types.map((type) => {
    if (type !== "wind") return t(`trip.highlightRow.${type}`);
    const wind = strongWind(weather);
    return wind?.measure === "gusts"
      ? t("trip.highlightRow.wind", { speed: wind.speed })
      : t("trip.highlightRow.windSustained", { speed: weather.windSpeed });
  });
  return { types, text: sentenceCase(listText(words)) };
}

export type HighlightView = NonNullable<ReturnType<typeof highlightView>>;

/** A highlight seen as the stop is left ("Rain on leaving"), as its row shows no weather to
 * tell it by. */
export const leavingView = (view: HighlightView | null, t: TripText) =>
  view && { ...view, text: t("trip.highlightLeaving", { highlight: view.text }) };

/** Whether the Highlight checkboxes are worth showing: while the forecast loads, and once it is
 * in only when some stop's arrival has weather to colour (not failed, nor all past it). */
export const canHighlight = (
  forecast: Loaded<unknown, unknown>["status"],
  rows: readonly { weather: unknown }[],
) => forecast === "loading" || (forecast === "done" && rows.some((row) => row.weather !== null));

/** The Highlight checkboxes, one per kind, ticked as `ticked` holds. */
export const highlightOptions = (ticked: readonly Highlight[], t: TripText) =>
  HIGHLIGHTS.map((type) => ({
    type,
    label: t(`trip.highlight.${type}`),
    checked: ticked.includes(type),
  }));
