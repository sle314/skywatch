import { type ChangeEvent, type KeyboardEvent, useId, useState } from "react";
import type { Translate } from "@/i18n";
import { DRIVE_HOURS } from "@/trip/address/trip-url";
import { TRAVEL_DAYS, travelDaysOf } from "@/trip/days/drive-days.helpers";
import type { DaySpread } from "@/trip/days/use-day-spread";

export type TravelDaysText = Translate<
  | "trip.travelDaysWrong"
  | "trip.travelDaysTooFew"
  | "trip.travelDaysTooFewNights"
  | "trip.travelDaysNights"
  | "trip.travelDaysWaiting"
  | "trip.travelDaysFewer"
  | "trip.travelDaysFewerTowns"
>;

export type TravelDaysSpread = Pick<DaySpread, "spread" | "outcome" | "clear">;

/** "Travel for X days": the days typed, spread over on Spread or Enter (`spread`), with why that
 * was refused or what it came to (`outcome`), dropped as other days are typed. */
export function useTravelDays({ spread, outcome, clear }: TravelDaysSpread, t: TravelDaysText) {
  const errorId = useId();
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  const submit = () => {
    const days = travelDaysOf(text);
    setWrong(days === null);
    if (days !== null) spread(days);
  };
  const tooFew = (days: number, between: boolean) =>
    between
      ? t("trip.travelDaysTooFewNights", { days, max: DRIVE_HOURS.max })
      : t("trip.travelDaysTooFew", { days, max: DRIVE_HOURS.max });
  const error = wrong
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
      setText(event.target.value);
      setWrong(false);
      clear();
    },
    submitOnEnter: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      submit();
    },
    submit,
  };
}
