import { useTranslations } from "next-intl";
import type { ReactNode, RefCallback } from "react";
import { dayHeadingView } from "@/trip/days/day-heading.helpers";
import {
  DayFact,
  DayFacts,
  DayHeader,
  DayHighlight,
  DayRoute,
  DayTitle,
  DayTitleActions,
  DayTitleRow,
  DayWarning,
  JoinDayButton,
  JoinDayRefused,
} from "@/trip/days/day-heading.style";
import { DayHours } from "@/trip/days/day-hours";
import { DayLeave } from "@/trip/days/day-leave";
import type { TripDay } from "@/trip/days/trip-days.helpers";
import type { DayLeaveChange } from "@/trip/days/use-day-leave";

/** A day's button joining it to the day before, ready to join. */
export type DayJoin = NonNullable<TripDay["header"]["joinBack"]> & { join: () => void };

/** A day's heading: its title, route, hours, leaving time, times, driving and the weather watched
 * for. Without `hours` or `changeLeave` the hours or leaving time show as text. */
export function DayHeading({
  header,
  hours,
  changeLeave,
  inputRef,
  join,
  actions,
  level = 3,
}: {
  header: Omit<TripDay["header"], "joinBack">;
  /** The hours driven each day and the setter, for a day whose hours can be changed. */
  hours?: { drive: number[]; change: (drive: number[]) => void };
  changeLeave?: DayLeaveChange;
  inputRef?: RefCallback<HTMLInputElement>;
  /** The button joining the day to the one before, and why it can't, if it can't. */
  join: DayJoin | null;
  /** Buttons at the end of the title, such as Share. */
  actions?: ReactNode;
  /** Its heading's level, one below the heading it sits under. */
  level?: 3 | 4;
}) {
  const t = useTranslations();
  const { hoursText, leaveText, joinRefusedId } = dayHeadingView(
    header.hours,
    header.leave,
    join,
    t,
  );
  return (
    <DayHeader>
      <DayTitleRow>
        <DayTitle level={level}>{header.title}</DayTitle>
        <DayTitleActions>
          {join && (
            <JoinDayButton label={join.label} refusedId={joinRefusedId} onClick={join.join}>
              {join.text}
            </JoinDayButton>
          )}
          {actions}
        </DayTitleActions>
      </DayTitleRow>
      {join?.refused && <JoinDayRefused id={join.refused.id}>{join.refused.text}</JoinDayRefused>}
      {header.route && <DayRoute>{header.route}</DayRoute>}
      <DayFacts>
        {hours ? (
          <DayHours
            field={header.hours}
            drive={hours.drive}
            change={hours.change}
            inputRef={inputRef}
          />
        ) : (
          <DayFact>{hoursText}</DayFact>
        )}
        {changeLeave && header.leave ? (
          <DayLeave field={header.leave} change={changeLeave} />
        ) : (
          leaveText && <DayFact>{leaveText}</DayFact>
        )}
        {header.times && <DayFact>{header.times}</DayFact>}
      </DayFacts>
      <DayFact>{header.drive}</DayFact>
      {header.longDay && <DayWarning>{header.longDay}</DayWarning>}
      {header.highlights && (
        <DayHighlight
          label={header.highlights.text}
          kinds={header.highlights.kinds}
          until={header.highlights.until}
        />
      )}
    </DayHeader>
  );
}
