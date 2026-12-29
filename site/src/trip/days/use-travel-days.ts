import { type ChangeEvent, type KeyboardEvent, useId, useState } from "react";
import type { Translate } from "@/i18n";
import { DRIVE_HOURS } from "@/trip/address/trip-url";
import { TRAVEL_DAYS, travelDaysOf, wrongTravelDays } from "@/trip/days/drive-days.helpers";
import type { DaySpread } from "@/trip/days/use-day-spread";
import { usePauseCommit } from "@/trip/days/use-pause-commit";

export type TravelDaysText = Translate<
  | "trip.travelDaysWrong"
  | "trip.travelDaysTooFew"
  | "trip.travelDaysTooFewNights"
  | "trip.travelDaysNights"
  | "trip.travelDaysWaiting"
  | "trip.travelDaysFewer"
  | "trip.travelDaysFewerTowns"
>;

export type TravelDaysSpread = Pick<DaySpread, "round" | "spread" | "waits" | "outcome" | "clear">;

/** "Travel for X days": the days typed, spread over as the day hours are written, after a pause
 * in typing, on leaving or on Enter, as each spread over the route shown may ask a new forecast;
 * at once when the spread waits for a route, as that asks nothing. With why it was refused or
 * what it came to (`outcome`), dropped as other days are typed. */
export function useTravelDays(
  { spread, waits, outcome, clear }: TravelDaysSpread,
  t: TravelDaysText,
) {
  const errorId = useId();
  const [text, setText] = useState("");
  // The text last spread over, so a pause, leaving and Enter spread it once.
  const [sent, setSent] = useState<string | null>(null);
  const days = travelDaysOf(text);
  const pending = days !== null && text !== sent ? days : null;
  const send = (typed: string, count: number) => {
    setSent(typed);
    spread(count);
  };
  const shown = usePauseCommit(
    !waits && pending !== null ? { value: pending } : null,
    text,
    (count) => send(text, count),
  );
  const commit = () => {
    if (shown.current && pending !== null) send(text, pending);
  };

  const tooFew = (count: number, between: boolean) =>
    between
      ? t("trip.travelDaysTooFewNights", { days: count, max: DRIVE_HOURS.max })
      : t("trip.travelDaysTooFew", { days: count, max: DRIVE_HOURS.max });
  const error = wrongTravelDays(text)
    ? t("trip.travelDaysWrong", TRAVEL_DAYS)
    : outcome?.kind === "tooFew"
      ? tooFew(outcome.days, outcome.between)
      : outcome?.kind === "nights"
        ? t("trip.travelDaysNights", { min: outcome.min })
        : null;
  const status =
    outcome?.kind === "waiting"
      ? t("trip.travelDaysWaiting", { days: outcome.days })
      : outcome?.kind === "fewer"
        ? t(outcome.short ? "trip.travelDaysFewer" : "trip.travelDaysFewerTowns", {
            days: outcome.days,
          })
        : null;
  return {
    value: text,
    error: error === null ? null : { id: errorId, text: error },
    errorId: error === null ? null : errorId,
    status,
    type: (event: ChangeEvent<HTMLInputElement>) => {
      const typed = event.target.value;
      setText(typed);
      setSent(null);
      clear();
      const count = travelDaysOf(typed);
      if (waits && count !== null) send(typed, count);
    },
    leave: commit,
    commitOnEnter: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      commit();
    },
  };
}
