/** How Compare cities lays out its cities: a full-width card each, or small cards in a grid. */
export const COMPARE_LAYOUTS = ["full", "compact"] as const;

export type CompareLayout = (typeof COMPARE_LAYOUTS)[number];

/** Reads a stored layout, anything but exactly `"compact"` as the full view. */
export const parseCompareLayout = (text: string | null): CompareLayout =>
  text === "compact" ? "compact" : "full";
