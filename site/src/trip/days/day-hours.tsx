import { useTranslations } from "next-intl";
import type { RefCallback } from "react";
import {
  DayHoursError,
  DayHoursFixed,
  DayHoursInput,
  DayHoursRow,
  DayHoursUnit,
} from "@/trip/days/day-hours.style";
import type { DayHoursField } from "@/trip/days/trip-days.helpers";
import { useDayHours } from "@/trip/days/use-day-hours";

/** The hours driven on one day, in that day's header; on a trip of one day, or driven without
 * stops, the hours of every day. */
export function DayHours(props: {
  field: DayHoursField;
  drive: number[];
  change: (drive: number[]) => void;
  inputRef?: RefCallback<HTMLInputElement>;
}) {
  const t = useTranslations();
  const hours = useDayHours(props, t);
  const { field } = props;
  if (field.label === null) return <DayHoursFixed>{field.fixed}</DayHoursFixed>;
  return (
    <>
      <DayHoursRow>
        <DayHoursInput
          ref={props.inputRef}
          label={field.label}
          value={hours.value}
          placeholder={field.placeholder}
          errorId={hours.error ? hours.errorId : null}
          onFocus={hours.focus}
          onChange={hours.type}
          onBlur={hours.leave}
          onKeyDown={hours.commitOnEnter}
        />
        <DayHoursUnit>{field.unit}</DayHoursUnit>
      </DayHoursRow>
      {hours.error && <DayHoursError id={hours.errorId}>{hours.error}</DayHoursError>}
    </>
  );
}
