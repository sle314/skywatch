import { HOUR_SECONDS } from "@/shared/clock";
import { isRecord, parseJson } from "@/shared/json";

/** The breaks taken on a day of driving: `minutes` long after every `everyHours` of driving, while
 * `on`. How often one stops is one's own, so it is kept across trips rather than in a trip's
 * address. Off, the values stay for when it is turned on again. */
export interface Breaks {
  on: boolean;
  everyHours: number;
  minutes: number;
}

export const BREAK_LIMITS = {
  everyHours: { min: 0.5, max: 12, step: 0.5 },
  minutes: { min: 5, max: 180, step: 5 },
} as const;

/** A short stop every two hours, as road-safety advice has it, until the visitor says otherwise. */
export const DEFAULT_BREAKS: Breaks = { on: true, everyHours: 2, minutes: 15 };

type Limit = { min: number; max: number; step: number };
const fits = (value: unknown, { min, max, step }: Limit): value is number =>
  typeof value === "number" && value >= min && value <= max && Number.isInteger(value / step);

/** Breaks as this version writes them, else null. */
export function strictBreaks(value: unknown): Breaks | null {
  if (!isRecord(value)) return null;
  const { on, everyHours, minutes, ...rest } = value;
  if (Object.keys(rest).length > 0 || typeof on !== "boolean") return null;
  if (!fits(everyHours, BREAK_LIMITS.everyHours) || !fits(minutes, BREAK_LIMITS.minutes)) {
    return null;
  }
  return { on, everyHours, minutes };
}

/** Breaks as stored, the default for nothing stored or what doesn't read. */
export function parseBreaks(text: string | null): Breaks {
  return (text === null ? null : strictBreaks(parseJson(text))) ?? DEFAULT_BREAKS;
}

export const isDefaultBreaks = (breaks: Breaks) =>
  JSON.stringify(breaks) === JSON.stringify(DEFAULT_BREAKS);

/** The breaks taken before arriving `driven` seconds into a day: one each time another
 * `everyHours` passes, none on arriving just as one falls due, as it is then taken after. */
export function breakSeconds(driven: number, breaks: Breaks): number {
  if (!breaks.on || driven <= 0) return 0;
  const taken = Math.ceil(driven / (breaks.everyHours * HOUR_SECONDS)) - 1;
  return taken * breaks.minutes * 60;
}

/** A typed value for one of the breaks' fields, a comma read as a decimal point; null unless it
 * fits that field. */
export function typedBreakValue(text: string, field: keyof typeof BREAK_LIMITS): number | null {
  const trimmed = text.trim().replace(",", ".");
  const value = trimmed === "" ? Number.NaN : Number(trimmed);
  return fits(value, BREAK_LIMITS[field]) ? value : null;
}
