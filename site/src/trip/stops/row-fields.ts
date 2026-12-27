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
