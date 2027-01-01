import { sliderValue } from "@/shared/slider-value";
import { holdsTrip } from "@/trip/address/trip-url";
import { comparisonMarks } from "@/trip/comparison/comparison-marks";
import { chosenDayRows } from "@/trip/days/trip-days.helpers";
import { nightsOnFind } from "@/trip/nights/trip-nights.helpers";
import { foldedSummary, tripSummary } from "@/trip/settings/trip-summary.helpers";
import type { TripDays } from "@/trip/stops/use-trip-days";
import { routeOnFind } from "@/trip/trip-workspace.helpers";
import type { TripControls } from "@/trip/use-trip-controls";
import type { TripCore, WorkspaceText } from "@/trip/use-trip-core";

const START_OVER_REFUSED_ID = "trip-start-over-refused";

/** The trip's settings form: its folded summary, places, departure, hours, spacing, and Find. */
export function settingsSection(
  core: TripCore,
  { days }: TripDays,
  controls: TripControls,
  { comparing, full }: { comparing: boolean; full: string | null },
  t: WorkspaceText,
) {
  const { settings, places, draft, changed, go, waiting, depart, routes, address } = core;
  const { fold, departField, current, tripNights, daySpread, ready, routesFound } = controls;
  function startOver(keep: boolean) {
    if (core.keptTrip !== null) {
      comparisonMarks.mark({ kind: "newTrip", carried: core.keptTrip, keep });
    }
    core.forget(keep ? { view: "trips" } : {});
    places.clear();
    departField.reset();
    daySpread.startOver();
    fold.onStartOver();
  }
  return {
    // Told from the address, the trip searched, whatever is being edited; the nights counted
    // from the address until the stops are placed, so it doesn't read "Non-stop" meanwhile.
    summary: routesFound
      ? foldedSummary(
          tripSummary(
            settings,
            core.departure,
            core.placed?.nights.length ?? settings.nights.length,
            t,
            core.timeZone,
          ),
          changed,
          t,
        )
      : null,
    summaryRef: controls.routesGoneRef,
    open: fold.open,
    toggle: fold.toggle,
    toggleRef: fold.toggleRef,
    formRef: fold.formRef,
    onFormFocus: fold.onFormFocus,
    startRef: fold.startRef,
    startClearRef: fold.startClearRef,
    from: places.field("from"),
    vias: places.vias,
    to: places.field("to"),
    swap: places.swap,
    timed: core.shownTimed,
    changeTimed: controls.changeTimed,
    depart: departField.fieldView(go, current, t),
    drive: {
      drive: core.shownDrive,
      daysNeeded: (core.timeline.at(-1)?.day ?? 0) + 1,
      change: controls.changeDrive,
      // The rows of days ending at a chosen night say so.
      chosenDays: chosenDayRows(days, t).map((row) =>
        row ? { ...row, remove: () => tripNights.toggleNight(row.index) } : null,
      ),
      travel: {
        round: daySpread.round,
        spread: daySpread.spread,
        waits: daySpread.waits,
        outcome: daySpread.outcome,
        clear: daySpread.clear,
      },
    },
    spacing: core.spacing,
    spacingText: t("trip.spacingValue", { km: core.spacing }),
    changeSpacing: (value: number | readonly number[]) =>
      address.setSpacing(sliderValue(value, settings.spacing)),
    commitSpacing: (value: number | readonly number[]) =>
      go({ ...current, spacing: sliderValue(value, settings.spacing) }),
    canFind: ready,
    // Picking places never searches by itself (each search costs), so say Find is waited for.
    unsearched: routesFound && ready && changed,
    /** New trip, null with nothing to start over from; `refused` says why it is off. */
    startOver:
      holdsTrip(settings) || holdsTrip(draft) || waiting !== null
        ? {
            run: () => startOver(comparing),
            refused: full ? { id: START_OVER_REFUSED_ID, text: full } : null,
            refusedId: full ? START_OVER_REFUSED_ID : null,
          }
        : null,
    /** New trip, keeping the trip shown as a compared trip when `keep`. */
    newTrip: startOver,
    // Finding the same places again only retries a failed search.
    find: () => {
      if (!ready) return;
      // Pins the departure shown, so the trip doesn't leave later as the hour moves on; an
      // untimed trip stays untimed, as `current` carries `timed`. A kept trip's places waiting
      // for this keep its departure as it was, "the next full hour" included.
      const pinned = waiting ? current.depart : (current.depart ?? depart);
      const route = routeOnFind(draft, waiting);
      const nights = nightsOnFind(draft, waiting, current);
      fold.onFind(changed);
      if (changed) {
        daySpread.searched(draft);
        go({ ...current, ...draft, depart: pinned, route, nights });
      } else if (routes.status === "failed") routes.retry();
    },
  };
}
