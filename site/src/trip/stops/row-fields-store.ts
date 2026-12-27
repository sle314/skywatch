import { createStoredChoice, type StoredChoice } from "@/shared/stored-choice";
import {
  DEFAULT_ROW_CHOICE,
  parseRowChoice,
  type RowChoice,
  type RowField,
  toggleField,
} from "@/trip/stops/row-fields";

/** Which parts of a stop's row its line shows, kept in this browser across trips. */
export interface RowFieldsStore extends StoredChoice<RowChoice> {
  /** The visitor ticking a part on or off. */
  toggle: (field: RowField) => void;
  /** The account's choice, taken without counting as the visitor's tick. */
  adopt: (choice: RowChoice) => void;
  /** Calls `onTick` after each of the visitor's ticks here, not an adopted or another tab's
   * change, and answers the call that stops it. */
  onTick: (onTick: () => void) => () => void;
}

export function createRowFieldsStore(choice: StoredChoice<RowChoice>): RowFieldsStore {
  const tickListeners = new Set<() => void>();
  return {
    ...choice,
    toggle(field) {
      choice.set(toggleField(choice.getSnapshot(), field));
      for (const listener of tickListeners) listener();
    },
    adopt: (value) => choice.set(value),
    onTick(onTick) {
      tickListeners.add(onTick);
      return () => tickListeners.delete(onTick);
    },
  };
}

export const rowFieldsStore = createRowFieldsStore(
  createStoredChoice<RowChoice>({
    key: "weather-row-fields",
    parse: parseRowChoice,
    format: JSON.stringify,
    empty: DEFAULT_ROW_CHOICE,
    logEvents: { readFailed: "row_fields_read_failed", saveFailed: "row_fields_save_failed" },
  }),
);
