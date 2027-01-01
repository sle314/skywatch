import { startTransition, useEffect, useEffectEvent, useRef, useState } from "react";
import { type TripSettings, tripQuery } from "@/trip/address/trip-url";
import type { PlannedStops } from "@/trip/days/day-ends";
import { type SpreadOutcome, spreadOutcome } from "@/trip/days/drive-days.helpers";
import { type Places, samePlaces } from "@/trip/places/trip-places.helpers";

/** What the last spread came to, with the trip it was for (none while it waits for a route). */
interface SpreadMemo {
  outcome: SpreadOutcome;
  trip: string | null;
}

/** What the last spread came to, held beside the route's forecast, which waits while a spread is
 * about to rewrite the hours of the route just found, so the stops it replaces aren't asked. */
export function useSpreadMemo(addressPlaces: Places) {
  const [last, setLast] = useState<SpreadMemo | null>(null);
  const waiting = last?.outcome.kind === "waiting" ? last.outcome : null;
  return {
    last,
    setLast,
    waiting,
    /** Whether the wait is for the places in the address, so it lands once their stops are planned. */
    landing: waiting !== null && samePlaces(waiting.places, addressPlaces),
  };
}

interface DaySpreadInput {
  memo: ReturnType<typeof useSpreadMemo>;
  /** What every change is written onto, its hours and leaving times as shown. */
  current: TripSettings;
  show: {
    drive: (drive: number[]) => void;
    leaveAt: (leaveAt: (string | null)[]) => void;
  };
  go: (next: TripSettings) => void;
  placed: PlannedStops | null;
  /** The places in the address, whose route `placed` is, and those being chosen in the form. */
  addressPlaces: Places;
  draft: Places;
}

/** Spreads the driving over a number of days, the same hours each: at once for the route shown,
 * else once the route of the places being chosen is found, or of those searched next. The wait
 * lives in this tab only, and an hours edit or Start over drops it. */
export function useDaySpread({
  memo,
  current,
  show,
  go,
  placed,
  addressPlaces,
  draft,
}: DaySpreadInput) {
  // What a spread came to is kept with the trip it was for, so it shows only while that trip does.
  const { last, setLast, waiting } = memo;
  const [round, setRound] = useState(0);

  const apply = (plan: PlannedStops, days: number) => {
    const { change, outcome } = spreadOutcome(plan, days, current.leaveAt);
    const next = change ? { ...current, ...change } : current;
    const kept = outcome && { outcome, trip: tripQuery(next) };
    if (!change) {
      setLast(kept);
      return;
    }
    // With the hours, so the forecast held for a waiting spread goes on only for the new stops.
    startTransition(() => {
      setLast(kept);
      show.drive(change.drive);
      show.leaveAt(change.leaveAt);
      go(next);
    });
  };

  const arrived = memo.landing ? placed : null;
  // Each wait lands once: until its transition commits the wait still shows, and a spread begun
  // again on every new plan would keep replacing that transition on a slow device, never landing.
  const landed = useRef<typeof waiting>(null);
  const applyWaiting = useEffectEvent((plan: PlannedStops) => {
    if (!waiting || landed.current === waiting) return;
    landed.current = waiting;
    apply(plan, waiting.days);
  });
  useEffect(() => {
    if (arrived && waiting) applyWaiting(arrived);
  }, [arrived, waiting]);

  const routeShown = placed !== null && samePlaces(draft, addressPlaces);
  return {
    /** Counts New trips, so the days typed go with the trip they were for. */
    round,
    /** Whether a spread asked now waits for a route, asking nothing until it lands. */
    waits: !routeShown,
    outcome: waiting ?? (last && last.trip === tripQuery(current) ? last.outcome : null),
    /** Spreads the driving over `days`, the same hours each day. */
    spread: (days: number) => {
      if (routeShown && placed) apply(placed, days);
      else setLast({ outcome: { kind: "waiting", days, places: draft }, trip: null });
    },
    /** Drops what the last spread came to, a wait included. */
    clear: () => setLast(null),
    startOver: () => {
      setLast(null);
      setRound((count) => count + 1);
    },
    /** Moves a wait onto the places searched, as one asked in the form is for the next search. */
    searched: (searched: Places) => {
      if (waiting) setLast({ outcome: { ...waiting, places: searched }, trip: null });
    },
  };
}

export type DaySpread = ReturnType<typeof useDaySpread>;
