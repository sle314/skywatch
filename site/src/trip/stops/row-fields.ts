import type { Translate } from "@/i18n";
import { isRecord, parseJson } from "@/shared/json";

/** The parts of a stop's row a person may move between the row and its details, each with
 * where it goes until they choose. The time, town, weather icon, temperature and night buttons
 * always stay on the row. */
export const ROW_FIELDS = [
  ["country", "row"],
  ["dayKm", "row"],
  ["condition", "row"],
  ["rain", "row"],
  ["zoneTime", "row"],
  ["watched", "row"],
  ["tripKm", "details"],
  ["altitude", "details"],
  ["chance", "details"],
  ["wind", "details"],
] as const;

export type RowField = (typeof ROW_FIELDS)[number][0];

/** Where each field goes: every known field in one list, each list in `ROW_FIELDS` order. */
export interface RowChoice {
  row: readonly RowField[];
  details: readonly RowField[];
}

export const DEFAULT_ROW_CHOICE: RowChoice = {
  row: ROW_FIELDS.filter(([, place]) => place === "row").map(([field]) => field),
  details: ROW_FIELDS.filter(([, place]) => place === "details").map(([field]) => field),
};

const KNOWN = new Set<string>(ROW_FIELDS.map(([field]) => field));
const isField = (value: unknown): value is RowField =>
  typeof value === "string" && KNOWN.has(value);

/** Every field in one list, in `ROW_FIELDS` order: one in `row` on the row, one in neither (added
 * since the choice was made) where it goes by default. */
function placed(row: readonly unknown[], details: readonly unknown[]): RowChoice {
  const onRow = new Set(row.filter(isField));
  const off = new Set(details.filter(isField));
  const onLine = ([field, byDefault]: (typeof ROW_FIELDS)[number]) =>
    onRow.has(field) || (!off.has(field) && byDefault === "row");
  return {
    row: ROW_FIELDS.filter(onLine).map(([field]) => field),
    details: ROW_FIELDS.filter((entry) => !onLine(entry)).map(([field]) => field),
  };
}

/** A kept choice as it reads now, or null when it isn't one; unknown fields are dropped. */
export function rowChoiceOf(value: unknown): RowChoice | null {
  if (!isRecord(value) || !Array.isArray(value.row) || !Array.isArray(value.details)) return null;
  return placed(value.row, value.details);
}

/** The choice kept in this browser, the usual one for nothing kept or text it can't read. */
export function parseRowChoice(text: string | null): RowChoice {
  return (text === null ? null : rowChoiceOf(parseJson(text))) ?? DEFAULT_ROW_CHOICE;
}

/** A choice sent to be kept, only as this version writes one: known fields, none twice. */
export function strictRowChoice(value: unknown): RowChoice | null {
  if (!isRecord(value)) return null;
  const { row, details, ...rest } = value;
  if (Object.keys(rest).length > 0 || !Array.isArray(row) || !Array.isArray(details)) return null;
  const all = [...row, ...details];
  if (!all.every(isField) || new Set(all).size !== all.length) return null;
  return placed(row, details);
}

/** The choice with `field` moved onto the row or off it. */
export function toggleField(choice: RowChoice, field: RowField): RowChoice {
  return choice.row.includes(field)
    ? placed(
        choice.row.filter((each) => each !== field),
        [...choice.details, field],
      )
    : placed([...choice.row, field], choice.details);
}

/** Whether `choice` is the usual one, which an account holding none shows anyway. */
export const isDefaultRowChoice = (choice: RowChoice) =>
  JSON.stringify(choice) === JSON.stringify(DEFAULT_ROW_CHOICE);

/** The parts only a trip with a departure has: its weather and times. */
const TIMED_FIELDS = new Set<RowField>([
  "condition",
  "rain",
  "zoneTime",
  "watched",
  "chance",
  "wind",
]);

/** The pickers' checkboxes: each field, ticked when its row shows it; without a departure the
 * parts only a timed trip has are dimmed, as ticking them would change nothing. */
export function rowFieldOptions(
  choice: RowChoice,
  timed: boolean,
  t: Translate<`trip.rowFieldLabels.${RowField}`>,
) {
  return ROW_FIELDS.map(([field]) => ({
    field,
    label: t(`trip.rowFieldLabels.${field}`),
    checked: choice.row.includes(field),
    disabled: !timed && TIMED_FIELDS.has(field),
  }));
}
