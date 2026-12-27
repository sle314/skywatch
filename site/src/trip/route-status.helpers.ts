import type { Translate } from "@/i18n";

type Loaded = { loading: boolean; failed: boolean };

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
  {
    towns,
    forecast,
    heights,
  }: {
    towns: Loaded & { retry: (() => void) | null };
    forecast: Loaded & { retry: () => void };
    heights: Loaded & { retry: () => void };
  },
  t: StatusText,
) {
  const notes = [
    {
      id: "towns",
      ...towns,
      loadingText: t("trip.findingTowns"),
      failedText: t("trip.townsFailed"),
    },
    {
      id: "forecast",
      ...forecast,
      loadingText: t("trip.loadingForecast"),
      failedText: t("trip.forecastFailed"),
    },
    {
      id: "heights",
      ...heights,
      loadingText: t("trip.loadingHeights"),
      failedText: t("trip.heightsFailed"),
    },
  ];
  return notes.flatMap(({ id, loading, failed, retry, loadingText, failedText }) => {
    if (loading) return [{ id, loading: true, text: loadingText, retry: null }];
    return failed ? [{ id, loading: false, text: failedText, retry }] : [];
  });
}
