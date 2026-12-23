import { type RefCallback, useEffect, useLayoutEffect, useRef } from "react";
import { cityViewView, type HourMark } from "@/forecast/city-view.helpers";
import type { Translate } from "@/i18n";
import type { City } from "@/weather/types";
import { type ForecastState, useForecast } from "@/weather/use-forecast";

/** Where focus goes once the view has changed, set only by a click on a card or on Back. */
type Pending = { to: "back" } | { to: "card"; date: string };

export function useCityView(
  city: City | null,
  days: number,
  date: string | null,
  onSelectDate: (date: string | null) => void,
  t: Translate<"forecast.openDay" | "forecast.openDayMarked">,
  {
    marks,
    forecast,
  }: {
    marks?: HourMark[];
    /** A forecast its caller also reads, so Try again retries the one both see. */
    forecast?: ForecastState & { retry: () => void };
  } = {},
) {
  const own = useForecast(forecast ? null : city);
  const state = forecast ?? own;
  const view = cityViewView(state, days, date, t, marks);

  // The clicked card or Back goes away with the click, which would drop focus to the page (or,
  // in a dialog, its start), so it moves to what replaced it. A layout effect, so it lands
  // before a dialog's own focus keeper sees nothing focused and steps in. It scrolls only as far
  // as shows it; an opened day's marked hour, scrolled to after, still wins.
  const pending = useRef<Pending | null>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const cards = useRef(new Map<string, HTMLButtonElement>());
  useLayoutEffect(() => {
    const target = pending.current;
    if (!target) return;
    const element = target.to === "back" ? backButton.current : cards.current.get(target.date);
    if (!element) return;
    pending.current = null;
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: "nearest" });
  });

  // A marked day can be screens down on a phone, so its card is scrolled to once, when it first
  // shows, focus staying where it is. A view opened on a day shows that day instead.
  const markedDay = view.cards?.find((card) => card.marks.length > 0)?.day.date ?? null;
  const markShown = useRef(date !== null);
  useEffect(() => {
    if (markedDay === null || markShown.current) return;
    markShown.current = true;
    cards.current.get(markedDay)?.scrollIntoView({ block: "nearest" });
  }, [markedDay]);

  const detailDate = view.detail?.date ?? null;
  return {
    ...view,
    retry: state.retry,
    backRef: backButton,
    cardRef:
      (day: string): RefCallback<HTMLButtonElement> =>
      (button) => {
        if (!button) return;
        cards.current.set(day, button);
        return () => {
          if (cards.current.get(day) === button) cards.current.delete(day);
        };
      },
    open: (day: string) => {
      pending.current = { to: "back" };
      onSelectDate(day);
    },
    back: () => {
      pending.current = detailDate === null ? null : { to: "card", date: detailDate };
      onSelectDate(null);
    },
  };
}
