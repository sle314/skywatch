import { useComparisonSync } from "@/trip/comparison/use-comparison-sync";
import { useComparedTrips, useTripColumns } from "@/trip/comparison/use-trip-columns";
import { tripListDraft } from "@/trip/save-list/trip-list-draft";
import { settingsSection } from "@/trip/settings/settings-section";
import { stopsSection } from "@/trip/stops/stops-section";
import { useTownOpening } from "@/trip/stops/use-town-opening";
import { useTripDays } from "@/trip/stops/use-trip-days";
import { toolsSection } from "@/trip/tools/tools-section";
import { useTripControls } from "@/trip/use-trip-controls";
import { useTripCore, type WorkspaceText } from "@/trip/use-trip-core";
import { useViewsSection } from "@/trip/views/use-views-section";

/** Every section of the route view, from one trip. */
export function useTripWorkspace(t: WorkspaceText) {
  const core = useTripCore(t);
  useComparisonSync(core.keptTrip, core.now);
  const days = useTripDays({ ...core, pictures: true }, t);
  const controls = useTripControls(core, days, t);
  const townOpener = useTownOpening(core.stops, core.times, t);
  const list = tripListDraft(core);
  const compared = useComparedTrips(core.keptTrip, t);
  const { newTrip, ...settings } = settingsSection(core, days, controls, compared, t);
  const columns = useTripColumns(
    core,
    {
      days: days.days,
      edits: {
        hours: { drive: core.shownDrive, change: controls.changeDrive },
        changeLeave: controls.changeLeave,
        toggleNight: controls.tripNights.toggleNight,
      },
      find: settings.find,
      startOver: newTrip,
    },
    t,
  );
  const views = useViewsSection(core, days, controls, list, townOpener, columns, t);
  const { town } = townOpener;
  const { clash } = core;
  return {
    heading: { title: t("trip.title"), subtitle: t("trip.subtitle") },
    clash: clash && { ...clash, noticeRef: controls.clashGoneRef },
    settings,
    tools: { ...toolsSection(core, controls, list, t), compare: columns.menu },
    views,
    columns: columns.row,
    // Outside the stop list, so an opening outlives the route going (the address changed under
    // it) and never comes back open with the route.
    town: { town: town.town, open: town.open, onClose: town.close, onClosed: town.closed },
    stops: stopsSection(core, days, controls, townOpener, t),
  };
}
