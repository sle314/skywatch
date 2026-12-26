import { DEFAULT_DAYS, parseDays } from "@/forecast/forecast-workspace.helpers";
import { createStoredChoice } from "@/shared/stored-choice";

/** How many forecast days Compare cities and Single city show, this browser's own. */
export const daysStore = createStoredChoice<number>({
  key: "weather-days",
  parse: parseDays,
  format: String,
  empty: DEFAULT_DAYS,
  logEvents: { readFailed: "days_read_failed", saveFailed: "days_save_failed" },
});
