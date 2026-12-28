import type { GraphAxis } from "@/trip/graph/graph-axes.helpers";
import { barWidth, type GraphLayout, round } from "@/trip/graph/graph-layout.helpers";
import type { GraphPoint } from "@/trip/graph/graph-points.helpers";
import { HIGHLIGHTS, type Highlight } from "@/weather/highlights";

const percent = (part: number, whole: number) => round((part / whole) * 100);

/** Where the drawing's icons line up from a band's right instead, so they stay inside it. */
const ICONS_FROM_RIGHT = 50;

type Watched = { index: number; from: number; to: number; kinds: Highlight[]; opens: boolean };

/** A band over each run of stops bringing weather ticked, naming every kind met, so a stretch of
 * rain reads as one, as on the strips and the map. A night's stop counts on arrival and again on
 * leaving, past its band, and no run crosses a night, which would read as weather all night. */
export function watchedRuns(
  points: GraphPoint[],
  axis: GraphAxis,
  layout: GraphLayout,
  ticked: readonly Highlight[],
  leaving: (index: number) => Highlight[],
) {
  const half = barWidth(layout, points.length) / 2;
  const met = (kinds: readonly Highlight[]) =>
    HIGHLIGHTS.filter((kind) => ticked.includes(kind) && kinds.includes(kind));
  const nights = new Set(axis.stretches.slice(0, -1).map((stretch) => stretch.last));
  const marks: Watched[] = points.flatMap((point) => {
    const x = axis.stopX(point.index);
    const arrival = { index: point.index, from: x - half, to: x + half, opens: false };
    if (!nights.has(point.index)) return [{ ...arrival, kinds: met(point.highlights) }];
    const morning = x + axis.band;
    return [
      { ...arrival, kinds: met(point.highlights) },
      {
        index: point.index,
        from: morning - half,
        to: morning + half,
        opens: true,
        kinds: met(leaving(point.index)),
      },
    ];
  });
  const runs: (Watched & { last: number })[] = [];
  let previous: Watched | undefined;
  for (const mark of marks) {
    const run = runs.at(-1);
    const joins =
      run !== undefined &&
      previous !== undefined &&
      run.last === previous.index &&
      previous.kinds.length > 0 &&
      !mark.opens &&
      mark.index === previous.index + 1 &&
      (previous.opens || !nights.has(previous.index));
    previous = mark;
    if (mark.kinds.length === 0) continue;
    if (joins && run) {
      run.last = mark.index;
      run.to = mark.to;
      run.kinds = HIGHLIGHTS.filter(
        (kind) => run.kinds.includes(kind) || mark.kinds.includes(kind),
      );
    } else runs.push({ ...mark, last: mark.index });
  }
  return runs.map((run) => {
    const from = Math.max(run.from, 0);
    const to = Math.min(run.to, layout.width);
    return {
      id: `${run.index}${run.opens ? "-morning" : ""}`,
      kinds: run.kinds,
      left: percent(from, layout.width),
      width: percent(to - from, layout.width),
      top: percent(layout.bandY, layout.height),
      height: percent(layout.bandHeight, layout.height),
      fromRight: percent((from + to) / 2, layout.width) > ICONS_FROM_RIGHT,
    };
  });
}
