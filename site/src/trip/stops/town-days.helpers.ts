import { cityViewView } from "@/forecast/city-view.helpers";
import { hourMarks, type TownDialogText, type TownOpening } from "@/forecast/town-dialog.helpers";
import type { Translate } from "@/i18n";
import { MAX_FORECAST_DAYS } from "@/weather/open-meteo.helpers";
import type { ForecastState } from "@/weather/use-forecast";

export type TownDaysText = TownDialogText &
  Translate<
    | "forecast.openDay"
    | "forecast.openDayMarked"
    | "forecast.loadFailed"
    | "forecast.noForecast"
    | "trip.townDaysLoading"
    | "trip.townDayToday"
  >;

/** What the strip is waiting on or why it has no cards; "" once it has them. */
function statusLine(
  { loading, failed, empty }: { loading: boolean; failed: boolean; empty: boolean },
  name: string,
  t: TownDaysText,
) {
  if (loading) return t("trip.townDaysLoading", { place: name });
  if (failed) return t("forecast.loadFailed");
  if (empty) return t("forecast.noForecast");
  return "";
}

/** The card to open on: the first marked day's, else the last when every mark is past the
 * forecast, else the first. */
function startIndex(cards: { marks: unknown[] }[] | null, places: { status: string }[]) {
  if (!cards) return 0;
  const marked = cards.findIndex((card) => card.marks.length > 0);
  if (marked >= 0) return marked;
  const allPast = places.length > 0 && places.every((place) => place.status === "past");
  return allPast ? Math.max(cards.length - 1, 0) : 0;
}

/** A stop's coming days as cards side by side: the card to open on and
 * the key that changes when it should be scrolled to again, today (the forecast's first day, the
 * town's own), lines for the trip's instants no card marks, and what is loading or went wrong. */
export function townDaysView(
  state: ForecastState,
  opening: TownOpening,
  viewerZone: string | undefined,
  t: TownDaysText,
) {
  const places =
    state.status === "done" ? hourMarks(opening.marks, state.value, t, viewerZone) : [];
  const marks = places.flatMap((place) => (place.mark ? [place.mark] : []));
  const view = cityViewView(state, MAX_FORECAST_DAYS, null, t, marks);
  // The card's Today tag sits outside its button, so the button's name says it too.
  const cards =
    view.cards?.map((card, index) =>
      index === 0
        ? { ...card, today: true, label: t("trip.townDayToday", { label: card.label }) }
        : { ...card, today: false },
    ) ?? null;
  const start = startIndex(cards, places);
  const startCard = cards?.[start];
  const name = opening.place.name;
  return {
    name,
    loading: view.loading,
    failed: view.failed,
    status: statusLine(view, name, t),
    placeholders: view.placeholders,
    cards,
    lines: places.filter((place) => place.mark === null).map((place) => place.line),
    start,
    startKey: `${opening.place.id}|${startCard?.day.date ?? ""}`,
  };
}
