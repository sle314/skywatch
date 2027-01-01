import type { Translate } from "@/i18n";
import type { DayHoursField, DayLeaveField, TripDay } from "@/trip/days/trip-days.helpers";

export type DayHeadingText = Translate<"trip.leavesAtTime" | "trip.dayHoursText">;

/** A day's hours and leaving time as text, for a heading that can't change them, and the id of
 * why it can't join the day before, if it can't. */
export function dayHeadingView(
  hours: DayHoursField,
  leave: DayLeaveField | null,
  join: TripDay["header"]["joinBack"],
  t: DayHeadingText,
) {
  return {
    joinRefusedId: join?.refused?.id ?? null,
    hoursText:
      hours.fixed ??
      (hours.value === ""
        ? hours.placeholder
        : t("trip.dayHoursText", { hours: hours.value, unit: hours.unit })),
    leaveText: leave && t("trip.leavesAtTime", { time: leave.value }),
  };
}
