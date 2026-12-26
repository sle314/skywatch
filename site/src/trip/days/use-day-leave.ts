import { type ChangeEvent, type KeyboardEvent, useId, useLayoutEffect, useState } from "react";
import { dayLeavePending, pausedDayLeave } from "@/trip/days/day-leave.helpers";
import type { DayLeaveField } from "@/trip/days/trip-days.helpers";
import { usePauseCommit } from "@/trip/days/use-pause-commit";

/** Sets when day `day` (from 1) leaves, null for the departure's time; answers why a time was
 * refused and put back, or null when it was taken. */
export type DayLeaveChange = (day: number, time: string | null) => string | null;

/** One day's leaving time, beside the day: written (`change`) after a pause in typing, on
 * leaving or on Enter. A cleared field is written as null, the departure's time, only on leaving
 * or Enter; one left half typed goes back to the time held. */
export function useDayLeave({ field, change }: { field: DayLeaveField; change: DayLeaveChange }) {
  const errorId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [partial, setPartial] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  // Hiding the page takes focus away whether or not the input hears of it.
  useLayoutEffect(() => () => setFocused(false), []);
  // What a blur from hiding the page kept gives way once the time held changes: by its own write
  // once shown again, or by one made elsewhere, which it must not write over.
  const [followed, setFollowed] = useState(field.value);
  if (followed !== field.value) {
    setFollowed(field.value);
    if (!focused) {
      setTyped(null);
      setPartial(false);
    }
  }
  const pending = dayLeavePending(typed, partial, field.value);

  const write = (time: string | null) => {
    const refused = change(field.day, time);
    setRefusal(refused);
    // A refused time goes back to the one kept.
    if (refused !== null) setTyped(null);
  };
  const shown = usePauseCommit(pausedDayLeave(typed, partial, field.value), typed ?? "", write);
  const commit = () => {
    if (shown.current && pending) write(pending.value);
  };

  return {
    value: typed ?? field.value,
    error: refusal,
    errorId,
    focus: () => setFocused(true),
    type: (event: ChangeEvent<HTMLInputElement>) => {
      const { value, validity } = event.target;
      setTyped(value);
      setPartial(value === "" && validity.badInput);
      setRefusal(null);
    },
    leave: () => {
      setFocused(false);
      // A blur from hiding the page keeps what is typed, written once it is shown again.
      if (!shown.current) return;
      commit();
      setTyped(null);
    },
    commitOnEnter: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter") return;
      commit();
      setTyped(null);
    },
  };
}
