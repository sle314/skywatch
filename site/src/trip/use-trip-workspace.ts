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
  const days = useTripDays({ ...core, pictures: true }, t);
  const controls = useTripControls(core, days, t);
  const townOpener = useTownOpening(core.stops, core.times, t);
  const list = tripListDraft(core);
  const views = useViewsSection(core, days, controls, list, townOpener, t);
  const { town } = townOpener;
  const { clash } = core;
  return {
    heading: { title: t("trip.title"), subtitle: t("trip.subtitle") },
    clash: clash && { ...clash, noticeRef: controls.clashGoneRef },
    settings: settingsSection(core, days, controls, t),
    tools: toolsSection(core, controls, list, t),
    views,
    // Outside the stop list, so an opening outlives the route going (the address changed under
    // it) and never comes back open with the route.
    town: { town: town.town, open: town.open, onClose: town.close, onClosed: town.closed },
    stops: stopsSection(core, days, controls, townOpener, t),
  };
}
