import { createStoredChoice, type StoredChoice } from "@/shared/stored-choice";
import {
  DEFAULT_ROW_CHOICE,
  parseRowChoice,
  type RowChoice,
  type RowField,
  toggleField,
} from "@/trip/stops/row-fields";

/** Which parts of a stop's row its line shows, this browser's own across trips. */
export interface RowFieldsStore extends StoredChoice<RowChoice> {
  toggle: (field: RowField) => void;
}

const choice = createStoredChoice<RowChoice>({
  key: "weather-row-fields",
  parse: parseRowChoice,
  format: JSON.stringify,
  empty: DEFAULT_ROW_CHOICE,
  logEvents: { readFailed: "row_fields_read_failed", saveFailed: "row_fields_save_failed" },
});

export const rowFieldsStore: RowFieldsStore = {
  ...choice,
  toggle: (field) => choice.set(toggleField(choice.getSnapshot(), field)),
};
