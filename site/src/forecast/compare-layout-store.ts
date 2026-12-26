import { type CompareLayout, parseCompareLayout } from "@/forecast/compare-layout.helpers";
import { createStoredChoice } from "@/shared/stored-choice";

/** Compare cities' layout, this browser's own. */
export const compareLayoutStore = createStoredChoice<CompareLayout>({
  key: "weather-compare-layout",
  parse: parseCompareLayout,
  format: (layout) => layout,
  empty: "full",
  logEvents: {
    readFailed: "compare_layout_read_failed",
    saveFailed: "compare_layout_save_failed",
  },
});
