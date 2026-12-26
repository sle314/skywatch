import { isRecord } from "@/shared/json";
import { checkedRoute, type ListRoute, readRoute } from "@/trip/save-list/list-route";
import type { City } from "@/weather/types";

/** A place in a list, with the day of the trip it is visited on: 0 (or absent) is the first. */
export type ListCity = City & { day?: number };

export interface SavedCityList {
  id: string;
  name: string;
  cities: ListCity[];
  /** The date of the trip's first day, `YYYY-MM-DD`, when the list has days. */
  start?: string;
  /** The route settings it was saved with from the route view. */
  route?: ListRoute;
}

/** A list as a save writes it: `route: null` clears the settings the stored list kept, while a
 * list without `route` leaves them as they are. */
export type WrittenList = Omit<SavedCityList, "route"> & { route?: ListRoute | null };

export const MAX_LIST_NAME = 80;
/** The last day a place can be set to, counted from 0; a slow trip can run past the forecast. */
export const MAX_DAY = 99;
/** The lists one account can hold. */
export const MAX_LISTS = 100;
/** The places a newly written list can hold: a route at 25 km spacing reaches it at ~6,250 km. */
export const MAX_LIST_CITIES = 250;
export const MAX_LIST_ID = 64;
export const MAX_CITY_ID = 100;
/** The longest place or country name a newly written list can hold. */
export const MAX_PLACE_TEXT = 200;

/** Why a list can't be written: it isn't one, or it holds more than `MAX_LIST_CITIES` places. */
export type ListProblem = "invalid" | "tooLong";

declare const checked: unique symbol;
/** A list `checkedList` passed, to show which lists are meant for a store. A hint, not a
 * guarantee: a spread copy (`{ ...list, name }`) keeps the brand, so every store checks again. */
export type CheckedList = WrittenList & { readonly [checked]: true };

export type ListCheck = { ok: true; list: CheckedList } | { ok: false; problem: ListProblem };

const inRange = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Math.abs(value) <= limit;

/** Whether `value` has the shape of a place; no length limits, so older places still read. */
export function isCity(value: unknown): value is City {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id !== "" &&
    typeof value.name === "string" &&
    value.name !== "" &&
    typeof value.country === "string" &&
    inRange(value.latitude, 90) &&
    inRange(value.longitude, 180)
  );
}

export const isDay = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_DAY;

/** Whether `value` is a real calendar date written `YYYY-MM-DD`; there was no year 0, and
 * Postgres refuses one. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** The trimmed name, or null when it is empty or too long. */
export function validName(name: string): string | null {
  const trimmed = name.trim();
  return trimmed && trimmed.length <= MAX_LIST_NAME ? trimmed : null;
}

/** What two list names are compared by: names equal in any case, or written with composed or
 * decomposed accents, clash. Every store compares this, never its own case folding, so a
 * database's collation can't disagree with the browser. */
export const nameKey = (name: string): string => name.normalize("NFC").toLowerCase();

/** The city with a day that can't be one dropped, so a bad day never costs the place. */
export function readCity(city: City & { day?: unknown }): ListCity {
  const { day, ...rest } = city;
  return isDay(day) && day > 0 ? { ...rest, day } : rest;
}

/** Whether `value` has the shape of a saved list, checked on every read. */
export function isSavedList(value: unknown): value is SavedCityList {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id !== "" &&
    typeof value.name === "string" &&
    validName(value.name) !== null &&
    Array.isArray(value.cities) &&
    value.cities.length > 0 &&
    value.cities.every(isCity)
  );
}

/** A list read back, its bad days, bad first day and settings no save would take dropped. */
export function readList(list: SavedCityList): SavedCityList {
  const { start, route, ...rest } = list;
  const read = { ...rest, cities: list.cities.map(readCity) };
  const dated = isIsoDate(start) ? { ...read, start } : read;
  const settings = readRoute(route);
  return settings ? { ...dated, route: settings } : dated;
}

/** The list a store keeps for the written `list`: its settings cleared by `null`, and those
 * already `stored` kept when it doesn't mention any. */
export function storedList(
  { route, ...list }: WrittenList,
  stored: ListRoute | undefined,
): SavedCityList {
  const settings = route === undefined ? stored : (route ?? undefined);
  return settings ? { ...list, route: settings } : list;
}

/** A surrogate not paired with its other half: with the `u` flag a pair reads as one code point,
 * so only a lone one matches. Stands in for `isWellFormed()`, which Firefox lacks before 119. */
const LONE_SURROGATE = /\p{Cs}/u;

/** Text a database can store as given: within `limit`, no NUL and no lone surrogate (Postgres
 * refuses both in text and jsonb). */
const writable = (text: string, limit: number) =>
  text.length <= limit && !LONE_SURROGATE.test(text) && !text.includes("\0");

/** Whether `value` can be a list's id in any store. */
export const isListId = (value: unknown): value is string =>
  typeof value === "string" && value !== "" && writable(value, MAX_LIST_ID);

function isWritableCity(value: unknown): value is City {
  return (
    isCity(value) &&
    writable(value.id, MAX_CITY_ID) &&
    writable(value.name, MAX_PLACE_TEXT) &&
    writable(value.country, MAX_PLACE_TEXT)
  );
}

/** A copy holding only a place's own fields, so nothing unknown is ever stored. */
function writtenCity(city: City & { day?: unknown }): ListCity {
  const { id, name, country, latitude, longitude, day } = city;
  return readCity({ id, name, country, latitude, longitude, day });
}

/** The settings a list is written with: kept, cleared (`null`) or not mentioned (`undefined`, as
 * a key set to undefined means nothing either); false when they can't be written. */
function writtenRoute(route: unknown): ListRoute | null | undefined | false {
  if (route === undefined || route === null) return route;
  return checkedRoute(route) ?? false;
}

/** `value` as a list to write, within every limit, or why it can't be one. Older lists are
 * read with `isSavedList` alone, so one past a limit set later is never hidden. */
export function checkedList(value: unknown): ListCheck {
  const invalid = { ok: false, problem: "invalid" } as const;
  if (!isRecord(value)) return invalid;
  const { id, name, cities, start, route } = value;
  if (!isListId(id)) return invalid;
  const trimmed = typeof name === "string" ? validName(name.normalize("NFC")) : null;
  if (trimmed === null || !writable(trimmed, MAX_LIST_NAME)) return invalid;
  if (!Array.isArray(cities) || cities.length === 0) return invalid;
  // Before the places, so a long route hears the limit it can act on, not a place it can't fix.
  if (cities.length > MAX_LIST_CITIES) return { ok: false, problem: "tooLong" };
  if (!cities.every(isWritableCity)) return invalid;
  if (start !== undefined && !isIsoDate(start)) return invalid;
  const settings = writtenRoute(route);
  if (settings === false) return invalid;
  const list = { id, name: trimmed, cities: cities.map(writtenCity) };
  const dated: WrittenList = isIsoDate(start) ? { ...list, start } : list;
  const written = settings === undefined ? dated : { ...dated, route: settings };
  return { ok: true, list: written as CheckedList };
}
