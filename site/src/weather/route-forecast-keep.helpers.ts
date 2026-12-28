import { HOUR_MS } from "@/shared/clock";
import { isRecord } from "@/shared/json";
import type { PlaceHours } from "@/weather/open-meteo.helpers";

/** How long a route's forecast is reused, in this page and across a reload alike: Open-Meteo
 * updates its models about hourly. */
export const ROUTE_FRESH_MS = 30 * 60 * 1000;

/** Whether a place-day asked `at` is still reused `now`; one asked "later" than now, as after the
 * device's clock was set back, is not. */
export function isFresh(at: number, now: number): boolean {
  const age = now - at;
  return age >= 0 && age < ROUTE_FRESH_MS;
}

/** How many place-days a tab keeps across a reload: about 830 characters each, so about 1.1
 * million in all, one long trip's 16-day advice and a few trips' days (each with a day either
 * side), leaving room for the trip and the list drafts kept in the same storage. */
export const PLACE_DAYS_STORED = 1_350;

/** One place-day's hours in columns, far smaller than an object an hour: when it was asked
 * (`at`), its zone (`z`), its UTC day's start (`d`), each hour's offset from it in hours (`o`),
 * then the temperature, code, precipitation, chance of rain, wind, gusts and humidity. */
export interface KeptSlot {
  at: number;
  z: string | null;
  d: number;
  o: number[];
  t: number[];
  c: number[];
  p: (number | null)[];
  q: (number | null)[];
  w: number[];
  g: (number | null)[];
  h: number[];
}

export const KEPT_VERSION = 2;

/** Every place-day kept; `v` changes whenever the hours asked or their shape do, so a tab's older
 * record is dropped rather than misread. */
export interface KeptSlots {
  v: typeof KEPT_VERSION;
  slots: Record<string, KeptSlot>;
}

export function encodeSlot(at: number, day: number, { hours, timeZone }: PlaceHours): KeptSlot {
  return {
    at,
    z: timeZone,
    d: day,
    o: hours.map((hour) => (hour.time - day) / HOUR_MS),
    t: hours.map((hour) => hour.temperature),
    c: hours.map((hour) => hour.code),
    p: hours.map((hour) => hour.precipitation),
    q: hours.map((hour) => hour.precipitationProbability),
    w: hours.map((hour) => hour.windSpeed),
    g: hours.map((hour) => hour.windGusts),
    h: hours.map((hour) => hour.humidity),
  };
}

export function decodeSlot(slot: KeptSlot): PlaceHours {
  return {
    timeZone: slot.z,
    hours: slot.o.map((offset, index) => ({
      time: slot.d + offset * HOUR_MS,
      temperature: slot.t[index] ?? 0,
      code: slot.c[index] ?? 0,
      precipitation: slot.p[index] ?? null,
      precipitationProbability: slot.q[index] ?? null,
      windSpeed: slot.w[index] ?? 0,
      windGusts: slot.g[index] ?? null,
      humidity: slot.h[index] ?? 0,
    })),
  };
}

const isNumbers = (value: unknown, count: number) =>
  Array.isArray(value) && value.length === count && value.every(Number.isFinite);

const isNumbersOrNulls = (value: unknown, count: number) =>
  Array.isArray(value) &&
  value.length === count &&
  value.every((item) => item === null || Number.isFinite(item));

function isKeptSlot(value: unknown): value is KeptSlot {
  if (!isRecord(value) || !Array.isArray(value.o)) return false;
  const count = value.o.length;
  return (
    Number.isFinite(value.at) &&
    Number.isFinite(value.d) &&
    (value.z === null || typeof value.z === "string") &&
    [value.o, value.t, value.c, value.w, value.h].every((column) => isNumbers(column, count)) &&
    [value.p, value.q, value.g].every((column) => isNumbersOrNulls(column, count))
  );
}

export const isKeptSlots = (value: unknown): value is KeptSlots =>
  isRecord(value) &&
  value.v === KEPT_VERSION &&
  isRecord(value.slots) &&
  Object.values(value.slots).every(isKeptSlot);

/** `slots` still fresh, without the oldest asked past `PLACE_DAYS_STORED`, oldest first: the
 * order a restore puts them back in, so the oldest are the first evicted. */
export function pruned<T extends { at: number }>(
  slots: Record<string, T>,
  now: number,
): Record<string, T> {
  const fresh = Object.entries(slots).filter(([, slot]) => isFresh(slot.at, now));
  const newest = fresh.sort(([, a], [, b]) => a.at - b.at).slice(-PLACE_DAYS_STORED);
  return Object.fromEntries(newest);
}
