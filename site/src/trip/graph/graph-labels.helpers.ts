import { type GraphLayout, round } from "@/trip/graph/graph-layout.helpers";
import { stopName } from "@/trip/stops/stop-rows.helpers";
import type { Stop } from "@/trip/stops/stops";
import type { TripText } from "@/trip/trip-text";

/** About how wide a character of the 10-unit labels is, to keep labels from overlapping. */
export const CHAR_WIDTH = 5.6;
/** How tall those labels are: the room a night's upright label takes across the graph, so a
 * narrower band gets no label. */
export const FONT_SIZE = 10;
const LABEL_GAP = 6;
const DAY_LABEL_INSET = 3;

/** Labels laid out in priority order, each pulled left to end at the plot's right edge rather
 * than run past it, and dropped where it would overlap one already placed. `textX` is where its
 * text is anchored; `x` stays at the mark it names. */
export function placeLabels<
  T extends { x: number; width: number; anchor: "start" | "middle" | "end" },
>(labels: T[], right: number): (T & { textX: number })[] {
  const placed: { from: number; to: number }[] = [];
  const kept: (T & { textX: number })[] = [];
  for (const label of labels) {
    const natural =
      label.anchor === "start"
        ? label.x
        : label.anchor === "end"
          ? label.x - label.width
          : label.x - label.width / 2;
    const from = Math.min(natural, right - label.width);
    const to = from + label.width;
    if (placed.some((other) => from < other.to + LABEL_GAP && to > other.from - LABEL_GAP)) {
      continue;
    }
    placed.push({ from, to });
    kept.push({ ...label, textX: round(label.x + from - natural) });
  }
  return kept.sort((a, b) => a.x - b.x);
}

export const textWidth = (...texts: string[]) =>
  Math.max(...texts.map((text) => text.length)) * CHAR_WIDTH;

export const dayLabel = (id: string, x: number, label: string) => ({
  id,
  x: round(x + DAY_LABEL_INSET),
  width: textWidth(label),
  anchor: "start" as const,
  label,
});

/** Each night's town, upright in its band, left out where it would overlap the one before
 * (the table still names every stop). */
export function nightBandLabels(
  nights: { id: string; index: number; x: number; width: number }[],
  stops: Stop[],
  layout: GraphLayout,
  t: TripText,
) {
  const y = layout.bandY + 4;
  const labels = placeLabels(
    nights.map((night) => {
      const stop = stops[night.index];
      return {
        id: night.id,
        x: round(night.x + night.width / 2),
        width: FONT_SIZE,
        anchor: "middle" as const,
        name: stop ? stopName(stop, t) : "",
      };
    }),
    layout.right,
  );
  // Upright, a name runs down the band: one longer than the panels shown would cross the towns.
  const fits = (name: string) => name.length * CHAR_WIDTH <= layout.bandHeight - 4;
  return labels
    .filter((label) => fits(label.name))
    .map((label) => ({
      ...label,
      y,
      // Upright text along the band, reading upwards from its foot.
      transform: `rotate(-90 ${label.textX} ${y})`,
    }));
}
