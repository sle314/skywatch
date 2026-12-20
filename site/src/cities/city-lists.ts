import { isRecord } from "@/shared/json";
import type { City } from "@/weather/types";

/** The parts of `localStorage` used here, so tests can hand in a fake. */
export type CityStorage = Pick<Storage, "getItem" | "setItem">;

/** A place in a list, with the day of the trip it is visited on: 0 (or absent) is the first. */
export type ListCity = City & { day?: number };

export interface SavedCityList {
  id: string;
  name: string;
  cities: ListCity[];
  /** The date of the trip's first day, `YYYY-MM-DD`, when the list has days. */
  start?: string;
}

/** What is saved as a list: its name, places and first day. */
export interface CityListDraft {
  name: string;
  cities: ListCity[];
  start?: string;
}

export const MAX_LIST_NAME = 80;
/** The last day a place can be set to, counted from 0; a slow trip can run past the forecast. */
export const MAX_DAY = 99;

export const CITIES_KEY = "weather-cities";
const LISTS_KEY = "weather-saved-city-lists";

export class DuplicateListNameError extends Error {
  constructor() {
    super("duplicate_list_name");
  }
}

/** The stored lists aren't a list at all, so changing them would destroy what is there. */
export class SavedListsUnreadableError extends Error {
  constructor() {
    super("saved_lists_unreadable");
  }
}

const inRange = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Math.abs(value) <= limit;

function isCity(value: unknown): value is City {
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

const isDay = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_DAY;

/** Whether `value` is a real calendar date written `YYYY-MM-DD`. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** The city with a day that can't be one dropped, so a bad day never costs the place. */
function readCity(city: City & { day?: unknown }): ListCity {
  const { day, ...rest } = city;
  return isDay(day) && day > 0 ? { ...rest, day } : rest;
}

function isSavedList(value: unknown): value is SavedCityList {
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

function readList(list: SavedCityList): SavedCityList {
  const { start, ...rest } = list;
  const read = { ...rest, cities: list.cities.map(readCity) };
  return isIsoDate(start) ? { ...read, start } : read;
}

/** The trimmed name, or null when it is empty or too long. */
export function validName(name: string): string | null {
  const trimmed = name.trim();
  return trimmed && trimmed.length <= MAX_LIST_NAME ? trimmed : null;
}

/** The array stored under `key` (empty when there is none), or null when what is there isn't
 * one, so a caller can leave it alone rather than write over it. */
function readArray(storage: CityStorage, key: string): unknown[] | null {
  const stored = storage.getItem(key);
  if (stored === null) return [];
  const parsed = parseJson(stored);
  if (Array.isArray(parsed)) return parsed;
  console.warn("stored_value_unreadable", { key });
  return null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The cities and first day in the text stored under `CITIES_KEY`, which earlier versions
 * wrote as the bare list of cities; anything unreadable is dropped. */
export function storedTrip(text: string | null): { cities: ListCity[]; start?: string } {
  if (text === null) return { cities: [] };
  const parsed = parseJson(text);
  const trip = Array.isArray(parsed) ? { cities: parsed } : parsed;
  if (!isRecord(trip) || !Array.isArray(trip.cities)) {
    console.warn("stored_value_unreadable", { key: CITIES_KEY });
    return { cities: [] };
  }
  const cities = trip.cities.filter(isCity).map(readCity);
  return isIsoDate(trip.start) ? { cities, start: trip.start } : { cities };
}

/** The entries that are whole lists; one that isn't is skipped, not the others. */
function readableLists(entries: unknown[]): SavedCityList[] {
  return entries
    .filter((entry, index): entry is SavedCityList => {
      if (isSavedList(entry)) return true;
      console.warn("saved_list_invalid", { index });
      return false;
    })
    .map(readList);
}

/** The saved lists that can still be read, or null when what is stored isn't a list of them. */
export function loadSavedCityLists(storage: CityStorage): SavedCityList[] | null {
  const entries = readArray(storage, LISTS_KEY);
  return entries === null ? null : readableLists(entries);
}

/** Every stored entry and the readable lists among them. Changes are made to the entries, so a
 * list this version can't read (damaged, or from a newer version) is written back, not lost. */
function listsToChange(storage: CityStorage): { entries: unknown[]; lists: SavedCityList[] } {
  const entries = readArray(storage, LISTS_KEY);
  if (entries === null) throw new SavedListsUnreadableError();
  return { entries, lists: readableLists(entries) };
}

const hasId = (entry: unknown, id: string) => isRecord(entry) && entry.id === id;

/** `entries` with the one with `id` replaced by `list`, or `list` added at the end. */
function withList<T>(entries: T[], list: SavedCityList): (T | SavedCityList)[] {
  return entries.some((entry) => hasId(entry, list.id))
    ? entries.map((entry) => (hasId(entry, list.id) ? list : entry))
    : [...entries, list];
}

/** Saves a new list, or replaces the one with `id`. Throws `DuplicateListNameError` when
 * another list has the name (in any case), `SavedListsUnreadableError`, or the browser's error
 * when it refuses. */
export function saveCityList(
  storage: CityStorage,
  { name, cities, start }: CityListDraft,
  id: string = crypto.randomUUID(),
): SavedCityList[] {
  const trimmed = validName(name);
  if (trimmed === null || cities.length === 0) throw new Error("invalid_city_list");
  if (start !== undefined && !isIsoDate(start)) throw new Error("invalid_city_list");
  const copies = cities.map((city) => readCity({ ...city }));
  const list = { id, name: trimmed, cities: copies, ...(start ? { start } : {}) };
  const { entries, lists } = listsToChange(storage);
  const lower = trimmed.toLowerCase();
  if (lists.some((entry) => entry.id !== id && entry.name.toLowerCase() === lower)) {
    throw new DuplicateListNameError();
  }
  storage.setItem(LISTS_KEY, JSON.stringify(withList(entries, list)));
  return withList(lists, list);
}

export function deleteCityList(storage: CityStorage, id: string): SavedCityList[] {
  const { entries, lists } = listsToChange(storage);
  storage.setItem(LISTS_KEY, JSON.stringify(entries.filter((entry) => !hasId(entry, id))));
  return lists.filter((entry) => entry.id !== id);
}

/** A copy of the list's cities with their days, so changing them never changes the saved list. */
export function recallCityList(list: SavedCityList): ListCity[] {
  return list.cities.map((city) => ({ ...city }));
}

/** Whether any place is set to a day after the first. */
export function hasDays(cities: ListCity[]): boolean {
  return cities.some((city) => (city.day ?? 0) > 0);
}

/** The places' last day, counted from 0. */
export const lastDay = (cities: ListCity[]): number =>
  Math.max(0, ...cities.map((city) => city.day ?? 0));

/** The city with its day set; day 0 is kept as no day, so lists without days stay as they were. */
function onDay<T extends ListCity>(city: T, day: number): T {
  const copy = { ...city };
  if (day > 0) copy.day = day;
  else delete copy.day;
  return copy;
}

/** The cities with the one with `id` set to `day`; a day that can't be one changes nothing. */
export function setCityDay<T extends ListCity>(cities: T[], id: string, day: number): T[] {
  if (!isDay(day)) return cities;
  return cities.map((city) => (city.id === id ? onDay(city, day) : city));
}

/** Every place back on the first day. */
export function clearDays<T extends ListCity>(cities: T[]): T[] {
  return hasDays(cities) ? cities.map((city) => onDay(city, 0)) : cities;
}

/** The cities in reverse order, their days mirrored so the return trip runs forward from day 0. */
export function reverseCities<T extends ListCity>(cities: T[]): T[] {
  const last = lastDay(cities);
  return cities.toReversed().map((city) => (last > 0 ? onDay(city, last - (city.day ?? 0)) : city));
}

/** The cities with the one with id `from` moved to where the one with id `to` is. */
export function moveCity<T extends City>(cities: T[], from: string, to: string): T[] {
  const fromIndex = cities.findIndex((city) => city.id === from);
  const toIndex = cities.findIndex((city) => city.id === to);
  const moving = cities[fromIndex];
  if (!moving || toIndex === -1 || fromIndex === toIndex) return cities;
  const rest = cities.toSpliced(fromIndex, 1);
  return rest.toSpliced(toIndex, 0, moving);
}

/** Adds a city at the end unless it is already in the list. */
export function addCity<T extends City>(cities: T[], city: T): T[] {
  return cities.some((entry) => entry.id === city.id) ? cities : [...cities, city];
}

export function removeCity<T extends City>(cities: T[], id: string): T[] {
  return cities.filter((city) => city.id !== id);
}
