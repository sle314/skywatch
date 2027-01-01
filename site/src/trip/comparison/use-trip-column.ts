import { useLayoutEffect, useMemo } from "react";
import { routesHeld } from "@/routing/route-api";
import { tripQuery, tripSettings } from "@/trip/address/trip-url";
import { columnEdits } from "@/trip/comparison/column-edits.helpers";
import type { BestMarks, ColumnReport } from "@/trip/comparison/column-summary.helpers";
import { columnView, markBest } from "@/trip/comparison/trip-column.helpers";
import { useTripDays } from "@/trip/stops/use-trip-days";
import type { WorkspaceText } from "@/trip/use-trip-core";
import { useTripPlan } from "@/trip/use-trip-plan";

/** A compared trip other than the one shown: its own plan, searched only once allowed or when
 * this page already holds its routes. */
export function useOtherColumn(
  {
    trip,
    number,
    now,
    searchAllowed,
    remove,
    move,
    change,
    held,
    select,
    use,
    columnKey,
    marks,
    report,
    variant,
  }: {
    variant: string | null;
    trip: string;
    columnKey: string;
    /** The lines each column is marked Best on, worked out from every column's report. */
    marks: BestMarks;
    /** Tells the columns what this one can be compared on. */
    report: (key: string, report: ColumnReport | null) => void;
    number: number;
    now: Date;
    searchAllowed: boolean;
    remove: () => void;
    use: () => void;
    move: (next: string) => void;
    /** Writes the trip as its days are edited. */
    change: (next: string) => void;
    held: string[];
    select: { run: () => void; refused: string | null };
  },
  t: WorkspaceText,
) {
  const settings = useMemo(() => tripSettings(trip), [trip]);
  const plan = useTripPlan(settings, {
    drive: settings.drive,
    nights: settings.nights,
    leaveAt: settings.leaveAt,
    now,
    askHeights: false,
    held: false,
    searchable: searchAllowed || routesHeld(settings),
  });
  const { drive, nights, leaveAt, timed } = settings;
  const { days } = useTripDays(
    { ...plan, shownDrive: drive, nights, leaveAt, timed, pictures: false },
    t,
  );
  const edits = plan.placed
    ? columnEdits(
        {
          settings,
          depart: plan.depart,
          placed: plan.placed,
          viaPlaces: plan.viaPlaces,
          dayCount: days.length,
        },
        now,
        (next) => change(tripQuery(next)),
        t,
      )
    : null;
  const view = columnView(
    {
      number,
      trip,
      selected: false,
      plan,
      now,
      move,
      held,
      remove: { run: remove, refused: null },
      select,
      use,
      days,
      variant,
      edits,
    },
    t,
  );
  // Before paint, so the marks never show a frame without this column; dropped with the column.
  const reported = JSON.stringify(view.report);
  useLayoutEffect(() => {
    report(columnKey, JSON.parse(reported));
    return () => report(columnKey, null);
  }, [report, columnKey, reported]);
  return markBest(view, marks, columnKey, t);
}
