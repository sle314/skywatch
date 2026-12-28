import type { Translate } from "@/i18n";
import type { Loaded } from "@/shared/loaded.helpers";
import type { RouteView } from "@/trip/views/route-views.helpers";

/** A load the route waits for, and how to ask it again. */
type RouteLoad = Loaded<unknown, string> & { retry: () => void };

export type StatusText = Translate<
  | "trip.findingTowns"
  | "trip.townsFailed"
  | "trip.loadingForecast"
  | "trip.forecastFailed"
  | "trip.loadingHeights"
  | "trip.heightsFailed"
>;

/** What the status under the tabs says, in the order the trip is put together: the towns, then
 * their forecast, then the road's heights; each failure with its Retry, when one can help. */
export function statusNotes(
  { towns, forecast, heights }: { towns: RouteLoad; forecast: RouteLoad; heights: RouteLoad },
  t: StatusText,
) {
  const notes = [
    {
      id: "towns",
      load: towns,
      // Only a finder that didn't answer may answer on a second try.
      retry: towns.status === "failed" && towns.error === "unavailable" ? towns.retry : null,
      loadingText: t("trip.findingTowns"),
      failedText: t("trip.townsFailed"),
    },
    {
      id: "forecast",
      load: forecast,
      retry: forecast.retry,
      loadingText: t("trip.loadingForecast"),
      failedText: t("trip.forecastFailed"),
    },
    {
      id: "heights",
      load: heights,
      retry: heights.retry,
      loadingText: t("trip.loadingHeights"),
      failedText: t("trip.heightsFailed"),
    },
  ];
  return notes.flatMap(({ id, load, retry, loadingText, failedText }) => {
    if (load.status === "loading") return [{ id, loading: true, text: loadingText, retry: null }];
    return load.status === "failed" ? [{ id, loading: false, text: failedText, retry }] : [];
  });
}

/** The notes that concern the open tab: Compare asks its towns' own forecasts, so neither the
 * route's forecast nor the road's heights matter to it. */
export function notesForView<Note extends { id: string }>(notes: Note[], view: RouteView) {
  return view === "compare" ? notes.filter((note) => note.id === "towns") : notes;
}
