import { type ChangeEvent, type KeyboardEvent, useId, useLayoutEffect, useState } from "react";
import type { Translate } from "@/i18n";
import { DRIVE_HOURS } from "@/trip/address/trip-url";
import {
  type DayHoursBase,
  dayHoursWrite,
  pausedDayHours,
  sameDrive,
  wrongHours,
} from "@/trip/days/drive-days.helpers";
import type { DayHoursField } from "@/trip/days/trip-days.helpers";
import { usePauseCommit } from "@/trip/days/use-pause-commit";

export type DayHoursText = Translate<"trip.driveHoursWrong">;

/** One day's hours, beside the day: written to the address (`change`) after a pause in typing,
 * on leaving or on Enter, each write worked out from the address's hours and the trip's days
 * when the input took focus (`dayHoursWrite`), so a write that splits the trip doesn't change
 * what the next keystroke writes. `drive` is what the address holds. */
export function useDayHours(
  {
    field,
    drive,
    change,
  }: { field: DayHoursField; drive: number[]; change: (drive: number[]) => void },
  t: DayHoursText,
) {
  const errorId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [base, setBase] = useState<DayHoursBase | null>(null);
  const [focused, setFocused] = useState(false);
  // Hiding the page takes focus away whether or not the input hears of it.
  useLayoutEffect(() => () => setFocused(false), []);
  // What a blur from hiding the page kept gives way once the address's hours change: by its own
  // write once shown again, or by one made elsewhere, which it must not write over.
  const [followed, setFollowed] = useState(drive);
  if (!sameDrive(followed, drive)) {
    setFollowed(drive);
    if (!focused) {
      setTyped(null);
      setBase(null);
    }
  }
  const paused = pausedDayHours(base, field.day, typed, drive);
  const shown = usePauseCommit(paused && { value: paused }, typed ?? "", change);

  const commit = () => {
    if (!shown.current || base === null || typed === null) return;
    const next = dayHoursWrite(base, field.day, typed);
    if (next && !sameDrive(next, drive)) change(next);
  };
  const wrong = typed !== null && wrongHours(typed);

  return {
    value: typed ?? field.value,
    error: wrong ? t("trip.driveHoursWrong", { min: DRIVE_HOURS.min, max: DRIVE_HOURS.max }) : null,
    errorId,
    focus: () => {
      setFocused(true);
      setBase({ drive, days: field.days });
    },
    type: (event: ChangeEvent<HTMLInputElement>) => setTyped(event.target.value),
    leave: () => {
      setFocused(false);
      // A blur from hiding the page keeps what is typed, written once it is shown again.
      if (!shown.current) return;
      commit();
      setTyped(null);
      setBase(null);
    },
    commitOnEnter: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter") return;
      commit();
      // The input shows what was written; text that isn't a day's driving stays, with its error.
      if (!wrong) setTyped(null);
    },
  };
}
