import { useTranslations } from "next-intl";
import {
  DepartDateHint,
  DepartDateInput,
  DepartDateLabel,
  DepartDateRow,
} from "@/trip/stops/depart-date.style";
import { type DepartDateField, useDepartDate } from "@/trip/stops/use-depart-date";

/** The departure's date above the days, so it changes without opening the settings; each day's
 * header has its leaving time. */
export function DepartDate({ field }: { field: DepartDateField }) {
  const t = useTranslations("trip");
  const date = useDepartDate(field);
  return (
    <DepartDateRow>
      <DepartDateLabel htmlFor={date.inputId}>{t("leavesOn")}</DepartDateLabel>
      <DepartDateInput
        id={date.inputId}
        value={date.value}
        min={field.min}
        max={field.max}
        hintId={date.errorId}
        onChange={date.type}
        onBlur={date.leave}
        {...date.picker}
      />
      <DepartDateHint id={date.errorId}>{date.error}</DepartDateHint>
    </DepartDateRow>
  );
}
