import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/shared/reduced-motion";
import type { OpenTown, TownAt } from "@/trip/stops/stop-rows.helpers";
import { type TownDaysText, townDaysView } from "@/trip/stops/town-days.helpers";
import { useFocusHandoff } from "@/trip/use-focus-handoff";
import { useForecast } from "@/weather/use-forecast";

/** A stop's coming days: its forecast, the strip opened on the arrival day, and the arrows'
 * ends; null once the stop is gone. Try again leaves the page when pressed, so its focus goes to
 * what `focusAfterRetry` answers. */
export function useTownDays(
  index: number,
  townAt: TownAt,
  openTown: OpenTown,
  focusAfterRetry: () => HTMLElement | null,
  t: TownDaysText,
) {
  const opening = townAt(index);
  const forecast = useForecast(opening?.place ?? null);
  const view = opening
    ? townDaysView(forecast, opening, Intl.DateTimeFormat().resolvedOptions().timeZone, t)
    : null;
  const retryRef = useFocusHandoff(focusAfterRetry);
  const scroller = useRef<HTMLUListElement | null>(null);
  const [ends, setEnds] = useState({ earlier: false, later: false });

  const readEnds = useCallback(() => {
    const list = scroller.current;
    if (!list) return;
    const earlier = list.scrollLeft > 1;
    const later = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
    setEnds((shown) =>
      shown.earlier === earlier && shown.later === later ? shown : { earlier, later },
    );
  }, []);

  // Scrolled again only when the place or the arrival day changes, so a refresh never pulls the
  // strip back while it is read; scrollLeft, as scrollIntoView would scroll the page too.
  const start = view?.start ?? 0;
  const startKey = view?.startKey ?? "";
  const scrolledFor = useRef<string | null>(null);
  useLayoutEffect(() => {
    const list = scroller.current;
    const first = list?.firstElementChild;
    const card = list?.children[start];
    if (!list || !(first instanceof HTMLElement) || !(card instanceof HTMLElement)) return;
    if (scrolledFor.current === startKey) return;
    scrolledFor.current = startKey;
    // From the first card, not the box's edge, so the padding before it stays in view.
    list.scrollLeft = card.offsetLeft - first.offsetLeft;
    readEnds();
  });

  const cardCount = view?.cards?.length ?? 0;
  useEffect(() => {
    if (cardCount > 0) readEnds();
  }, [cardCount, readEnds]);

  const scrollerRef = useCallback(
    (list: HTMLUListElement | null) => {
      scroller.current = list;
      if (!list) return;
      const observer = new ResizeObserver(readEnds);
      observer.observe(list);
      return () => {
        observer.disconnect();
        scroller.current = null;
      };
    },
    [readEnds],
  );

  const step = (direction: -1 | 1) => {
    const list = scroller.current;
    const card = list?.firstElementChild;
    if (!list || !(card instanceof HTMLElement)) return;
    const gap = Number.parseFloat(getComputedStyle(list).columnGap) || 0;
    list.scrollBy({
      left: direction * (card.offsetWidth + gap),
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  if (!view) return null;
  return {
    ...view,
    strip: view.loading || view.cards !== null,
    canEarlier: ends.earlier,
    canLater: ends.later,
    scrollerRef,
    readEnds,
    earlier: () => step(-1),
    later: () => step(1),
    openDay: (date: string, button: HTMLElement) => openTown(index, button, date),
    retry: forecast.retry,
    retryRef,
  };
}
