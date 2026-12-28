import { type RefCallback, startTransition, useEffect, useRef, useState } from "react";
import { type TripNight, type TripSettings, tripQuery } from "@/trip/address/trip-url";
import type { PlannedStops } from "@/trip/days/day-ends";
import { joinedDays, movedBack } from "@/trip/days/day-moves.helpers";
import { stopNight } from "@/trip/nights/trip-nights.helpers";
import type { ViaOnRoute } from "@/trip/stops/stops";
import type { City } from "@/weather/types";

interface DayMovesInput {
  /** What every change is written onto, its hours, nights and leaving times as shown. */
  current: TripSettings;
  show: {
    drive: (drive: number[]) => void;
    nights: (nights: TripNight[]) => void;
    leaveAt: (leaveAt: (string | null)[]) => void;
  };
  go: (next: TripSettings) => void;
  placed: PlannedStops | null;
  viaPlaces: ViaOnRoute[];
  /** Moves focus to the moon of the stop ending a day at a place once the nights change. */
  focusChosen: (place: City, newRoute: boolean) => void;
}

/** The actions that move stops from one day of driving to the day before, and where focus goes
 * after them. */
export function useDayMoves({ current, show, go, placed, viaPlaces, focusChosen }: DayMovesInput) {
  const dayCount = placed ? placed.overnights.length + 1 : 0;
  // The days' sections shift under their keys, so the pressed button may stay on the page for
  // another day: once the stops are planned for the join, focus the joined day's hours. Stops
  // planned again for anything else first (the road's heights arriving) don't count, and any
  // other change to the trip drops the wait.
  const hoursInputs = useRef(new Map<number, HTMLInputElement>());
  const [waiting, setWaiting] = useState<{
    day: number;
    days: number;
    placed: PlannedStops;
    from: string;
    joined: string;
  } | null>(null);
  const trip = tripQuery(current);
  useEffect(() => {
    if (waiting === null) return;
    if (trip !== waiting.joined) {
      if (trip !== waiting.from) setWaiting(null);
      return;
    }
    if (placed === waiting.placed) return;
    if (dayCount < waiting.days) hoursInputs.current.get(waiting.day)?.focus();
    setWaiting(null);
  }, [waiting, placed, dayCount, trip]);

  const plan = placed && {
    placed,
    nights: current.nights,
    drive: current.drive,
    leaveAt: current.leaveAt,
    viaPlaces,
  };
  const write = (next: Pick<TripSettings, "drive" | "nights" | "leaveAt">) =>
    startTransition(() => {
      show.drive(next.drive);
      show.nights(next.nights);
      show.leaveAt(next.leaveAt);
      go({ ...current, ...next });
    });

  return {
    /** Joins day `day` (from 2) to the day before, unless the joined day would drive too long. */
    joinDay: (day: number) => {
      const next = plan && joinedDays(plan, day);
      if (!placed || !next) return;
      const joined = tripQuery({ ...current, ...next });
      if (joined !== trip) setWaiting({ day: day - 1, days: dayCount, placed, from: trip, joined });
      write(next);
    },
    /** Moves the stop at `index` and the stops before it in its day into the day before. */
    moveBack: (index: number) => {
      const next = plan && movedBack(plan, index);
      const stop = placed?.stops[index];
      if (!next || !stop) return;
      // The row moves into the day before's section, so focus would drop to the page.
      focusChosen(stopNight(stop, viaPlaces).place, false);
      write(next);
    },
    /** Registers day `day`'s hours input, so focus can move to it. */
    hoursRef:
      (day: number): RefCallback<HTMLInputElement> =>
      (input) => {
        if (!input) return;
        hoursInputs.current.set(day, input);
        return () => {
          if (hoursInputs.current.get(day) === input) hoursInputs.current.delete(day);
        };
      },
  };
}

export type DayMoves = ReturnType<typeof useDayMoves>;
