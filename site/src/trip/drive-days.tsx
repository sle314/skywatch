import { useTranslations } from "next-intl";
import {
  AddDayButton,
  DriveActions,
  DriveDayName,
  DriveFieldset,
  DriveHoursError,
  DriveHoursInput,
  DriveList,
  DriveNote,
  DriveRow,
  DriveUnit,
  NonStopButton,
  RemoveDayButton,
} from "@/trip/drive-days.style";
import { useDriveDays } from "@/trip/use-drive-days";

/** How long the car is driven each day, one entry per day, the last repeating for later days;
 * none drives without overnight stops. */
export function DriveDays(props: {
  drive: number[];
  daysNeeded: number;
  change: (drive: number[]) => void;
}) {
  const t = useTranslations();
  const days = useDriveDays(props, t);
  return (
    <DriveFieldset ref={days.editor} legend={t("trip.drive")} onBlur={days.leave}>
      <DriveList>
        {days.rows.map((row) => (
          <DriveRow key={row.key}>
            <DriveDayName>{row.day}</DriveDayName>
            <DriveHoursInput
              ref={row.inputRef}
              label={row.inputLabel}
              value={row.value}
              errorId={row.error ? row.errorId : null}
              onChange={row.change}
              onKeyDown={days.commitOnEnter}
            />
            <DriveUnit>{t("trip.driveUnit")}</DriveUnit>
            <RemoveDayButton label={row.removeLabel} onClick={row.remove} />
            {row.error && <DriveHoursError id={row.errorId}>{row.error}</DriveHoursError>}
          </DriveRow>
        ))}
      </DriveList>
      {days.empty && <DriveNote>{t("trip.driveNone")}</DriveNote>}
      {days.repeats && <DriveNote>{days.repeats}</DriveNote>}
      <DriveActions>
        <AddDayButton ref={days.addButton} disabled={!days.canAdd} onClick={days.add}>
          {t("trip.addDriveDay")}
        </AddDayButton>
        {!days.empty && (
          <NonStopButton onClick={days.clear}>{t("trip.driveNonStop")}</NonStopButton>
        )}
      </DriveActions>
    </DriveFieldset>
  );
}
