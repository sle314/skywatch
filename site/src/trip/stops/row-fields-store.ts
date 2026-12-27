import { createStoredChoice } from "@/shared/stored-choice";
import { type TickedChoice, tickedChoice } from "@/shared/ticked-choice";
import {
  DEFAULT_ROW_CHOICE,
  parseRowChoice,
  type RowChoice,
  type RowField,
  toggleField,
} from "@/trip/stops/row-fields";

/** Which parts of a stop's row its line shows, kept in this browser across trips. */
export type RowFieldsStore = TickedChoice<RowChoice, RowField>;

export const rowFieldsStore: RowFieldsStore = tickedChoice(
  createStoredChoice<RowChoice>({
    key: "weather-row-fields",
    parse: parseRowChoice,
    format: JSON.stringify,
    empty: DEFAULT_ROW_CHOICE,
    logEvents: { readFailed: "row_fields_read_failed", saveFailed: "row_fields_save_failed" },
  }),
  toggleField,
);
