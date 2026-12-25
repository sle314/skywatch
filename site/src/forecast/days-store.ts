import { DEFAULT_DAYS, parseDays } from "@/forecast/forecast-workspace.helpers";
import { pageStorage } from "@/shared/page-storage";
import {
  type ChoiceEvents,
  type ChoiceStorage,
  createStoredChoice,
  type StoredChoice,
} from "@/shared/stored-choice";

const DAYS_KEY = "weather-days";

/** How many forecast days Compare cities and Single city show, this browser's own, for
 * `useSyncExternalStore`. */
export function createDaysStore(
  storage: () => ChoiceStorage | null,
  events: ChoiceEvents | null,
): StoredChoice<number> {
  return createStoredChoice<number>({
    key: DAYS_KEY,
    parse: parseDays,
    format: String,
    empty: DEFAULT_DAYS,
    logEvents: { readFailed: "days_read_failed", saveFailed: "days_save_failed" },
    storage,
    events,
  });
}

export const daysStore = createDaysStore(
  pageStorage,
  typeof window === "undefined" ? null : window,
);
