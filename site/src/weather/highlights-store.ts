import { pageStorage } from "@/shared/page-storage";
import {
  type ChoiceEvents,
  type ChoiceStorage,
  createStoredChoice,
  type StoredChoice,
} from "@/shared/stored-choice";
import { HIGHLIGHTS, type Highlight, highlightsParam, parseHighlights } from "@/weather/highlights";

const HIGHLIGHTS_KEY = "weather-highlights";

/** The weather ticked to highlight along a route, this browser's own, for
 * `useSyncExternalStore`. */
export interface HighlightsStore extends StoredChoice<readonly Highlight[]> {
  toggle: (type: Highlight) => void;
}

const NONE: readonly Highlight[] = [];

/** A store holding its own copy of the ticks, so ticking works with storage blocked. */
export function createHighlightsStore(
  storage: () => ChoiceStorage | null,
  events: ChoiceEvents | null,
): HighlightsStore {
  const choice = createStoredChoice<readonly Highlight[]>({
    key: HIGHLIGHTS_KEY,
    parse: parseHighlights,
    format: highlightsParam,
    empty: NONE,
    logEvents: { readFailed: "highlights_read_failed", saveFailed: "highlights_save_failed" },
    storage,
    events,
  });
  return {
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
}

export const highlightsStore = createHighlightsStore(
  pageStorage,
  typeof window === "undefined" ? null : window,
);
