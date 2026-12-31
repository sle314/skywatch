import { createStoredChoice } from "@/shared/stored-choice";
import { type TickedChoice, tickedChoice } from "@/shared/ticked-choice";
import { type Breaks, DEFAULT_BREAKS, parseBreaks } from "@/trip/days/breaks";

/** The breaks taken on a day of driving, kept in this browser across trips. */
export type BreaksStore = TickedChoice<Breaks, never>;

export const breaksStore: BreaksStore = tickedChoice(
  createStoredChoice<Breaks>({
    key: "trip-breaks",
    parse: parseBreaks,
    format: JSON.stringify,
    empty: DEFAULT_BREAKS,
    logEvents: { readFailed: "breaks_read_failed", saveFailed: "breaks_save_failed" },
  }),
  (current) => current,
);
