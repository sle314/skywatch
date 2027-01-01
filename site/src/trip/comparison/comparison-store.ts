import { isRecord } from "@/shared/json";
import type { KeyStorage } from "@/shared/page-storage";
import { storedValue } from "@/shared/stored-value";
import type { ExternalStore } from "@/shared/use-store";
import {
  type Comparison,
  type Entry,
  isComparing,
  MAX_TRIPS,
  NO_COMPARISON,
  type Removed,
} from "@/trip/comparison/comparison.helpers";

/** One step back: a removed trip, the whole comparison after Stop comparing, the trip an
 * opening let go of for want of room, or this tab's comparison after the account's replaced it. */
export type Undo =
  | { kind: "removed"; removed: Removed }
  | { kind: "stopped"; comparison: Comparison; shown: string | null }
  | { kind: "replaced"; trip: string; column: number }
  | { kind: "account"; comparison: Comparison };

interface ComparisonState {
  comparison: Comparison;
  /** Whether compared trips may search their routes: not after a reload until asked. */
  searchAllowed: boolean;
  undo: Undo | null;
}

const isEntry = (value: unknown): value is Entry =>
  isRecord(value) && typeof value.id === "string" && typeof value.trip === "string";

const isComparison = (value: unknown): value is Comparison =>
  isRecord(value) &&
  Array.isArray(value.others) &&
  value.others.length < MAX_TRIPS &&
  value.others.every(isEntry) &&
  typeof value.selectedAt === "number" &&
  Number.isInteger(value.selectedAt) &&
  value.selectedAt >= 0 &&
  value.selectedAt <= value.others.length &&
  typeof value.selectedId === "string" &&
  (value.newTripFrom === undefined || typeof value.newTripFrom === "string");

const kept = storedValue<Comparison>({
  key: "weather-comparison",
  isValue: isComparison,
  logEvents: { readFailed: "comparison_read_failed", saveFailed: "comparison_save_failed" },
});

type ComparisonStores = { tab: KeyStorage | null; browser: KeyStorage | null };

const START: ComparisonState = { comparison: NO_COMPARISON, searchAllowed: false, undo: null };

let state = START;
let loaded = false;
let fromBrowser = false;
let stores: ComparisonStores = { tab: null, browser: null };
const listeners = new Set<() => void>();

function keep(comparison: Comparison) {
  kept.save(stores.tab, comparison);
  kept.save(stores.browser, comparison);
}

function publish(next: ComparisonState) {
  state = next;
  for (const onChange of listeners) onChange();
}

/** The trips compared beside the route view's own, kept per tab and browser. */
export const comparisonStore: ExternalStore<ComparisonState> & {
  load(into: ComparisonStores, addressNamesPlace: boolean): void;
  set(comparison: Comparison, undo?: Undo | null): void;
  /** An edit within a column: keeps the undo step, but drops the account-clash Undo, which would
   * throw the edit away. */
  edit(comparison: Comparison): void;
  /** Takes a comparison from elsewhere (the account), whose trips wait for Find routes. */
  seed(comparison: Comparison, undo: Undo | null): void;
  allowSearch(): void;
  forgetUndo(): void;
  comparing(): boolean;
  fromBrowser(): boolean;
} = {
  subscribe(onChange) {
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  },
  getSnapshot: () => state,
  getServerSnapshot: () => START,
  /** Once per page: this tab's copy, else the browser's for a new tab whose address names no
   * place, so a link just opened never lands among old trips. */
  load(into, addressNamesPlace) {
    if (loaded) return;
    loaded = true;
    stores = into;
    const inTab = kept.load(into.tab);
    const found = inTab ?? (addressNamesPlace ? null : kept.load(into.browser));
    fromBrowser = inTab === null && found !== null;
    if (found) state = { ...START, comparison: found };
  },
  /** Any change clears the undo step, unless it brings one. */
  set(comparison, undo = null) {
    keep(comparison);
    publish({ ...state, comparison, undo });
  },
  edit(comparison) {
    keep(comparison);
    publish({ ...state, comparison, undo: state.undo?.kind === "account" ? null : state.undo });
  },
  seed(comparison, undo) {
    keep(comparison);
    publish({ comparison, searchAllowed: false, undo });
  },
  allowSearch() {
    if (!state.searchAllowed) publish({ ...state, searchAllowed: true });
  },
  forgetUndo() {
    if (state.undo) publish({ ...state, undo: null });
  },
  comparing: () => isComparing(state.comparison),
  /** Whether this tab's comparison was brought from the browser's copy as the page loaded. */
  fromBrowser: () => fromBrowser,
};

/** For tests: back to a page that has read nothing. */
export function resetComparisonStore() {
  state = START;
  loaded = false;
  fromBrowser = false;
  stores = { tab: null, browser: null };
}
