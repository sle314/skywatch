import { createStoredChoice } from "@/shared/stored-choice";
import { type TickedChoice, tickedChoice } from "@/shared/ticked-choice";
import { HIGHLIGHTS, type Highlight, highlightsParam, parseHighlights } from "@/weather/highlights";

/** The weather ticked to highlight along a route, kept in this browser. */
export type HighlightsStore = TickedChoice<readonly Highlight[], Highlight>;

const NONE: readonly Highlight[] = [];

export const highlightsStore: HighlightsStore = tickedChoice(
  createStoredChoice<readonly Highlight[]>({
    key: "weather-highlights",
    parse: parseHighlights,
    format: highlightsParam,
    empty: NONE,
    logEvents: { readFailed: "highlights_read_failed", saveFailed: "highlights_save_failed" },
  }),
  (ticked, type) =>
    ticked.includes(type)
      ? ticked.filter((each) => each !== type)
      : HIGHLIGHTS.filter((each) => each === type || ticked.includes(each)),
);
