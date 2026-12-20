import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Translate } from "@/i18n";
import {
  allDays,
  committedDays,
  DRIVE_COMMIT_MS,
  type DriveDay,
  daysOnAddress,
  daysPastListed,
  driveDaysOf,
  pausedDrive,
  sameDrive,
  withDayAdded,
  wrongHours,
} from "@/trip/drive-days.helpers";
import { DRIVE_HOURS } from "@/trip/trip-url";

export type DriveDaysText = Translate<
  | "trip.drivingDay"
  | "trip.driveDayHours"
  | "trip.removeDriveDay"
  | "trip.driveThen"
  | "trip.driveHoursWrong"
>;

/** The hours typed for each day, written to the address (`change`) after a pause in typing, when
 * focus leaves the editor or on Enter, and at once on adding or removing a day; not on every
 * keystroke, as each write may ask for a new forecast. `drive` is what the address holds,
 * `daysNeeded` the days the trip takes. */
export function useDriveDays(
  {
    drive,
    daysNeeded,
    change,
  }: { drive: number[]; daysNeeded: number; change: (drive: number[]) => void },
  t: DriveDaysText,
) {
  const id = useId();
  const [days, setDays] = useState(() => driveDaysOf(drive));
  const [written, setWritten] = useState<number[] | null>(null);
  // When the address's hours change (a link, New trip, the editor's own write), the inputs
  // follow unless they already say it.
  const [followed, setFollowed] = useState(drive);
  if (!sameDrive(followed, drive)) {
    setFollowed(drive);
    setDays(daysOnAddress(days, drive, written));
    if (!sameDrive(written, drive)) setWritten(null);
  }

  // Hiding the page (Activity, on going to another view) may blur the input under it; a write
  // then would bring the visitor back to the route. Layout cleanups run before that blur.
  const shown = useRef(false);
  useLayoutEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  // Timed from an effect, not the change handler, so hiding the page or a new address cancels it.
  const writePaused = useEffectEvent((next: number[]) => {
    if (!shown.current) return;
    setWritten(next);
    change(next);
  });
  useEffect(() => {
    const next = pausedDrive(days, drive);
    if (next === null) return;
    const timer = setTimeout(() => writePaused(next), DRIVE_COMMIT_MS);
    return () => clearTimeout(timer);
  }, [days, drive]);

  // Removing a day takes away its focused button: focus Add day instead. Adding the last day
  // allowed disables Add day under focus: focus that day's hours instead.
  const addButton = useRef<HTMLButtonElement>(null);
  const lastHours = useRef<HTMLInputElement>(null);
  const [moveFocus, setMoveFocus] = useState<"add" | "lastHours" | null>(null);
  useEffect(() => {
    if (moveFocus === null) return;
    (moveFocus === "add" ? addButton : lastHours).current?.focus();
    setMoveFocus(null);
  }, [moveFocus]);

  // Text that isn't a day's driving is kept, not written, so its error stays in view.
  const commit = (next: DriveDay[]): DriveDay[] => {
    if (!shown.current) return days;
    setWritten(null);
    const saved = committedDays(next);
    if (saved === null) {
      setDays(next);
      return next;
    }
    setDays(saved.days);
    if (!sameDrive(saved.drive, drive)) change(saved.drive);
    return saved.days;
  };
  // Moving between the editor's own controls writes nothing: its buttons write as they act.
  const editor = useRef<HTMLFieldSetElement>(null);
  const leave = (event: FocusEvent<HTMLFieldSetElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && editor.current?.contains(next)) return;
    commit(days);
  };
  const last = drive.at(-1);
  const more = daysPastListed(drive, daysNeeded);

  return {
    rows: days.map(({ key, text }, index) => ({
      key,
      day: t("trip.drivingDay", { day: index + 1 }),
      inputLabel: t("trip.driveDayHours", { day: index + 1 }),
      removeLabel: t("trip.removeDriveDay", { day: index + 1 }),
      value: text,
      error: wrongHours(text)
        ? t("trip.driveHoursWrong", { min: DRIVE_HOURS.min, max: DRIVE_HOURS.max })
        : null,
      errorId: `${id}-day-${key}-error`,
      inputRef: index === days.length - 1 ? lastHours : undefined,
      change: (event: ChangeEvent<HTMLInputElement>) =>
        setDays(days.map((day) => (day.key === key ? { key, text: event.target.value } : day))),
      remove: () => {
        setMoveFocus("add");
        commit(days.filter((day) => day.key !== key));
      },
    })),
    empty: days.length === 0,
    repeats: last !== undefined && more > 0 ? t("trip.driveThen", { hours: last, more }) : null,
    editor,
    leave,
    commitOnEnter: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") commit(days);
    },
    canAdd: !allDays(days),
    add: () => {
      if (allDays(commit(withDayAdded(days)))) setMoveFocus("lastHours");
    },
    addButton,
    clear: () => {
      setMoveFocus("add");
      commit([]);
    },
  };
}
