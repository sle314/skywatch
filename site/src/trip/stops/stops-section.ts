import { setAsideNotes } from "@/trip/days/trip-days.helpers";
import type { TownOpener } from "@/trip/stops/use-town-opening";
import type { TripDays } from "@/trip/stops/use-trip-days";
import { TOWNS_CREDITS } from "@/trip/trip-text";
import { driveNote, withBreaks } from "@/trip/trip-workspace.helpers";
import type { TripControls } from "@/trip/use-trip-controls";
import type { TripCore, WorkspaceText } from "@/trip/use-trip-core";

/** The Days view: each day of driving's stops, their row fields, nights and leaving times. */
export function stopsSection(
  core: TripCore,
  { days, rowFields, nightNames, canAddNight }: TripDays,
  controls: TripControls,
  { townAt, openTown }: TownOpener,
  t: WorkspaceText,
) {
  const { stops, settings, timed, forecast, weather, timeZone, placed, towns } = core;
  const { tripNights, dayMoves } = controls;
  return {
    summary: stops ? t("trip.stopsSummary", { count: stops.length, km: settings.spacing }) : "",
    // Each day ending at a chosen night drops it from its foot, and each after the first joins
    // the day before from its header.
    days: days.map((day, index) => {
      const end = day.removeNight;
      const { joinBack } = day.header;
      return {
        ...day,
        header: {
          ...day.header,
          joinBack: joinBack && { ...joinBack, join: () => dayMoves.joinDay(index + 1) },
        },
        stripLoading: timed && forecast.status === "loading",
        removeNight: end && { ...end, remove: () => tripNights.toggleListedNight(end.index) },
      };
    }),
    oneDay: days.length <= 1,
    timed,
    rowFields,
    drive: core.shownDrive,
    changeDrive: controls.changeDrive,
    hoursRef: dayMoves.hoursRef,
    changeLeave: controls.changeLeave,
    departDate: controls.departDate,
    // Each stop's own clock once the forecast has told the zones; the viewer's until then.
    timesIn: weather?.zones?.some(Boolean)
      ? t("trip.timesLocal", { zone: timeZone })
      : t("trip.timesIn", { zone: timeZone }),
    drivingNote: withBreaks(
      driveNote(settings.drive, nightNames, core.departure, t, timeZone, core.leaveAt) ??
        t(timed && core.breaks.on ? "trip.nonStopBreaks" : "trip.nonStop"),
      timed ? core.breaks : null,
      t,
    ),
    setAside: placed ? setAsideNotes(placed.setAside, t) : [],
    toggleNight: tripNights.toggleListedNight,
    moveBack: dayMoves.moveBack,
    removeNight: tripNights.removeSetAsideNight,
    moonRef: tripNights.moonRef,
    searchRef: tripNights.searchRef,
    canAddNight,
    addNight: tripNights.addNight,
    sleepElsewhere: tripNights.sleepElsewhere,
    credit: towns.status === "done" ? TOWNS_CREDITS[towns.value.source] : null,
    townAt,
    openTown,
  };
}
