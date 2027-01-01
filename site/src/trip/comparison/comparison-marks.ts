import type { Mark } from "@/trip/comparison/comparison.helpers";

// Causes are marked where a change starts, as a browser event can't tell them apart: the router
// handles Back inside a transition, and a hidden view hears nothing.

let pending: Mark | null = null;

/** The marks that call `go` themselves and so win over the edit mark `go` would set. */
const OUTRANKS_EDIT = new Set<Mark["kind"]>(["select", "newTrip", "opened"]);

export const comparisonMarks = {
  mark(mark: Mark) {
    if (mark.kind === "edit" && pending && OUTRANKS_EDIT.has(pending.kind)) return;
    pending = mark;
  },
  peek: () => pending,
  clear() {
    pending = null;
  },
  /** The route view showed what was opened: an opening that changed no trip is done with. */
  dropOpened() {
    if (pending?.kind === "opened") pending = null;
  },
};
