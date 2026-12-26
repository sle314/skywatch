import { createStoredChoice, type StoredChoice } from "@/shared/stored-choice";
import { HIGHLIGHTS, type Highlight, highlightsParam, parseHighlights } from "@/weather/highlights";

/** The weather ticked to highlight along a route, this browser's own. */
export interface HighlightsStore extends StoredChoice<readonly Highlight[]> {
  toggle: (type: Highlight) => void;
}

const NONE: readonly Highlight[] = [];

const choice = createStoredChoice<readonly Highlight[]>({
  key: "weather-highlights",
  parse: parseHighlights,
  format: highlightsParam,
  empty: NONE,
  logEvents: { readFailed: "highlights_read_failed", saveFailed: "highlights_save_failed" },
});

export const highlightsStore: HighlightsStore = {
  ...choice,
  toggle(type) {
    const ticked = choice.getSnapshot();
    choice.set(
      ticked.includes(type)
        ? ticked.filter((each) => each !== type)
        : HIGHLIGHTS.filter((each) => each === type || ticked.includes(each)),
    );
  },
};
