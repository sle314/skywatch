import { type CompareLayout, parseCompareLayout } from "@/forecast/compare-layout.helpers";
import { pageStorage } from "@/shared/page-storage";
import {
  type ChoiceEvents,
  type ChoiceStorage,
  createStoredChoice,
  type StoredChoice,
} from "@/shared/stored-choice";

const COMPARE_LAYOUT_KEY = "weather-compare-layout";

/** Compare cities' layout, this browser's own, for `useSyncExternalStore`. */
export function createCompareLayoutStore(
  storage: () => ChoiceStorage | null,
  events: ChoiceEvents | null,
): StoredChoice<CompareLayout> {
  return createStoredChoice<CompareLayout>({
    key: COMPARE_LAYOUT_KEY,
    parse: parseCompareLayout,
    format: (layout) => layout,
    empty: "full",
    logEvents: {
      readFailed: "compare_layout_read_failed",
      saveFailed: "compare_layout_save_failed",
    },
    storage,
    events,
  });
}

export const compareLayoutStore = createCompareLayoutStore(
  pageStorage,
  typeof window === "undefined" ? null : window,
);
