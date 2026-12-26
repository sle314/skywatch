import { useTranslations } from "next-intl";
import {
  DayLeaveHint,
  DayLeaveInput,
  DayLeaveLabel,
  DayLeaveRow,
} from "@/trip/days/day-leave.style";
import type { DayLeaveField } from "@/trip/days/trip-days.helpers";
import { type DayLeaveChange, useDayLeave } from "@/trip/days/use-day-leave";

/** When one day leaves, in that day's header: day 1's sets the departure's time. */
export function DayLeave(props: { field: DayLeaveField; change: DayLeaveChange }) {
  const t = useTranslations("trip");
  const leave = useDayLeave(props);
  return (
    <DayLeaveRow>
      <DayLeaveLabel>{t("leavesAt")}</DayLeaveLabel>
      <DayLeaveInput
        label={props.field.label}
        value={leave.value}
        hintId={leave.errorId}
        onFocus={leave.focus}
        onChange={leave.type}
        onBlur={leave.leave}
        onKeyDown={leave.commitOnEnter}
      />
      <DayLeaveHint id={leave.errorId}>{leave.error}</DayLeaveHint>
    </DayLeaveRow>
  );
}
