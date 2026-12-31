import { useTranslations } from "next-intl";
import {
  AddDayButton,
  BreaksFieldset,
  BreaksRow,
  BreaksToggle,
  DriveActions,
  DriveChosenNight,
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
  RemoveNightButton,
} from "@/trip/days/drive-days.style";
import { TravelDays } from "@/trip/days/travel-days";
import {
  type BreakField,
  type ChosenDay,
  useBreaksSetting,
  useDriveDays,
} from "@/trip/days/use-drive-days";
import type { TravelDaysSpread } from "@/trip/days/use-travel-days";

/** How long the car is driven each day, one entry per day, the last repeating for later days;
 * none drives without overnight stops. */
export function DriveDays(props: {
  drive: number[];
  daysNeeded: number;
  change: (drive: number[]) => void;
  /** For each day ending at a chosen night, what its row says and how to drop the night. */
  chosenDays: (ChosenDay | null)[];
  /** "Travel for X days", spreading the same hours over them, and what that came to. */
  travel: TravelDaysSpread;
}) {
  const t = useTranslations();
  const days = useDriveDays(props, t);
  return (
    <DriveFieldset ref={days.editor} legend={t("trip.drive")} onBlur={days.leave}>
      <TravelDays key={props.travel.round} {...props.travel} />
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
            {row.chosen && (
              <DriveChosenNight>
                <DriveNote>{row.chosen.text}</DriveNote>
                <RemoveNightButton label={row.chosen.removeLabel} onClick={row.chosen.remove}>
                  {t("trip.removeNightText")}
                </RemoveNightButton>
              </DriveChosenNight>
            )}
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

/** How often and how long one stops on a day of driving, which the arrival times include. */
export function BreaksSetting() {
  const t = useTranslations();
  const { on, toggle, every, minutes } = useBreaksSetting(t);
  return (
    <BreaksFieldset legend={t("trip.breaks")}>
      <BreaksToggle checked={on} onChange={toggle}>
        {t("trip.breaksOn")}
      </BreaksToggle>
      <BreaksRow>
        <DriveUnit>{t("trip.breaksEvery")}</DriveUnit>
        <BreakInput field={every} />
        <DriveUnit>{t("trip.breaksEveryUnit")}</DriveUnit>
        <BreakInput field={minutes} />
        <DriveUnit>{t("trip.breaksMinutesUnit")}</DriveUnit>
        {every.error && <DriveHoursError id={every.errorId}>{every.error}</DriveHoursError>}
        {minutes.error && <DriveHoursError id={minutes.errorId}>{minutes.error}</DriveHoursError>}
      </BreaksRow>
    </BreaksFieldset>
  );
}

function BreakInput({ field }: { field: BreakField }) {
  return (
    <DriveHoursInput
      label={field.label}
      value={field.value}
      disabled={field.disabled}
      errorId={field.error ? field.errorId : null}
      onChange={field.change}
      onBlur={field.commit}
      onKeyDown={field.commitOnEnter}
    />
  );
}
