import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { Translate } from "@/i18n";
import { useStore } from "@/shared/use-store";
import { DRIVE_HOURS } from "@/trip/address/trip-url";
import { BREAK_LIMITS, type Breaks, typedBreakValue } from "@/trip/days/breaks";
import { breaksStore } from "@/trip/days/breaks-store";
import {
  allDays,
  committedDays,
  type DriveDay,
  daysOnAddress,
  daysPastListed,
  driveDaysOf,
  pausedDrive,
  sameDrive,
  withDayAdded,
  wrongHours,
} from "@/trip/days/drive-days.helpers";
import { usePauseCommit } from "@/trip/days/use-pause-commit";

/** What a settings row says of a day ending at a chosen night, and how to drop that night. */
export interface ChosenDay {
  text: string;
  inputLabel: string;
  removeLabel: string;
  remove: () => void;
}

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
    chosenDays,
  }: {
    drive: number[];
    daysNeeded: number;
    change: (drive: number[]) => void;
    chosenDays: (ChosenDay | null)[];
  },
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

  const typed = days.map((day) => day.text).join("\n");
  const paused = pausedDrive(days, drive);
  const shown = usePauseCommit(paused && { value: paused }, typed, (next) => {
    setWritten(next);
    change(next);
  });

  // Removing a day takes away its focused button: focus Add day instead. Adding the last day
  // allowed disables Add day under focus, and removing a day's night takes its button away:
  // focus that day's hours instead (a number: the day's key).
  const addButton = useRef<HTMLButtonElement>(null);
  const hoursInputs = useRef(new Map<number, HTMLInputElement>());
  const [moveFocus, setMoveFocus] = useState<"add" | number | null>(null);
  useEffect(() => {
    if (moveFocus === null) return;
    (moveFocus === "add" ? addButton.current : hoursInputs.current.get(moveFocus))?.focus();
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
    rows: days.map(({ key, text }, index) => {
      const chosen = chosenDays[index] ?? null;
      return {
        key,
        day: t("trip.drivingDay", { day: index + 1 }),
        inputLabel: chosen?.inputLabel ?? t("trip.driveDayHours", { day: index + 1 }),
        chosen: chosen && {
          ...chosen,
          remove: () => {
            setMoveFocus(key);
            chosen.remove();
          },
        },
        removeLabel: t("trip.removeDriveDay", { day: index + 1 }),
        value: text,
        error: wrongHours(text)
          ? t("trip.driveHoursWrong", { min: DRIVE_HOURS.min, max: DRIVE_HOURS.max })
          : null,
        errorId: `${id}-day-${key}-error`,
        inputRef: (input: HTMLInputElement | null) => {
          if (input) hoursInputs.current.set(key, input);
          else hoursInputs.current.delete(key);
        },
        change: (event: ChangeEvent<HTMLInputElement>) =>
          setDays(days.map((day) => (day.key === key ? { key, text: event.target.value } : day))),
        remove: () => {
          setMoveFocus("add");
          commit(days.filter((day) => day.key !== key));
        },
      };
    }),
    empty: days.length === 0,
    repeats: last !== undefined && more > 0 ? t("trip.driveThen", { hours: last, more }) : null,
    editor,
    leave,
    commitOnEnter: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") commit(days);
    },
    canAdd: !allDays(days),
    add: () => {
      const next = commit(withDayAdded(days));
      const added = next.at(-1);
      if (allDays(next) && added) setMoveFocus(added.key);
    },
    addButton,
    clear: () => {
      setMoveFocus("add");
      commit([]);
    },
  };
}

export type BreaksSettingText = Translate<
  | "trip.breaksEveryLabel"
  | "trip.breaksMinutesLabel"
  | "trip.breaksEveryWrong"
  | "trip.breaksMinutesWrong"
>;

type Field = keyof typeof BREAK_LIMITS;

/** One of the breaks' number fields: what is typed shows until it is taken, on leaving it or
 * Enter, or refused with an error while it doesn't fit; dropped once breaks are turned off, here
 * or from elsewhere, as a field disabled while focused gets no blur. */
function useBreakField(field: Field, breaks: Breaks, label: string, wrong: string) {
  const errorId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [wasOn, setWasOn] = useState(breaks.on);
  if (wasOn !== breaks.on) {
    setWasOn(breaks.on);
    setTyped(null);
    setRefused(false);
  }
  const commit = () => {
    if (typed === null) return;
    const value = typedBreakValue(typed, field);
    setRefused(value === null);
    if (value === null) return;
    setTyped(null);
    breaksStore.choose({ ...breaks, [field]: value });
  };
  return {
    label,
    value: typed ?? String(breaks[field]),
    disabled: !breaks.on,
    error: refused ? wrong : null,
    errorId,
    change: (event: ChangeEvent<HTMLInputElement>) => setTyped(event.target.value),
    commit,
    commitOnEnter: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") commit();
    },
  };
}

export type BreakField = ReturnType<typeof useBreakField>;

/** The breaks taken on a day of driving, kept across trips, and their fields. */
export function useBreaksSetting(t: BreaksSettingText) {
  const breaks = useStore(breaksStore);
  const { everyHours, minutes } = BREAK_LIMITS;
  return {
    on: breaks.on,
    toggle: (on: boolean) => breaksStore.choose({ ...breaks, on }),
    every: useBreakField(
      "everyHours",
      breaks,
      t("trip.breaksEveryLabel"),
      t("trip.breaksEveryWrong", { min: everyHours.min, max: everyHours.max }),
    ),
    minutes: useBreakField(
      "minutes",
      breaks,
      t("trip.breaksMinutesLabel"),
      t("trip.breaksMinutesWrong", { min: minutes.min, max: minutes.max, step: minutes.step }),
    ),
  };
}
