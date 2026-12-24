import {
  checkedList,
  isCity,
  isDay,
  isIsoDate,
  isListId,
  isSavedList,
  type ListCity,
  nameKey,
  readCity,
  readList,
  type SavedCityList,
  storedList,
  type WrittenList,
} from "@/cities/list-validation";
import type { TripList } from "@/cities/working-trip";
import { isRecord, parseJson } from "@/shared/json";
import type { ListRoute } from "@/trip/list-route";
import type { City } from "@/weather/types";

/** The parts of `localStorage` used here, so tests can hand in a fake. */
export type CityStorage = Pick<Storage, "getItem" | "setItem">;

/** What is saved as a list: its name, places and first day, and the route settings it keeps
 * (`null` clears those stored; left out, they stay). */
export interface CityListDraft {
  name: string;
  cities: ListCity[];
  start?: string;
  route?: ListRoute | null;
}

export const CITIES_KEY = "weather-cities";
const LISTS_KEY = "weather-saved-city-lists";

export class DuplicateListNameError extends Error {
  constructor() {
    super("duplicate_list_name");
  }
}

/** The list holds more places than a list can. */
export class ListTooLongError extends Error {
  constructor() {
    super("list_too_long");
  }
}

/** The list holds something no list can be saved with, such as an empty or over-long text. */
export class InvalidListError extends Error {
  constructor() {
    super("invalid_city_list");
  }
}

/** The stored lists aren't a list at all, so changing them would destroy what is there. */
export class SavedListsUnreadableError extends Error {
  constructor() {
    super("saved_lists_unreadable");
  }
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

/** The cities and first day in the text stored under `CITIES_KEY` (one key, so another tab's
 * change or a refused write never leaves them out of step; earlier versions wrote the bare list
 * of cities); anything unreadable is dropped. */
export function storedTrip(text: string | null): {
  cities: ListCity[];
  start?: string;
  list?: TripList;
} {
  if (text === null) return { cities: [] };
  const parsed = parseJson(text);
  const trip = Array.isArray(parsed) ? { cities: parsed } : parsed;
  if (!isRecord(trip) || !Array.isArray(trip.cities)) {
    console.warn("stored_value_unreadable", { key: CITIES_KEY });
    return { cities: [] };
  }
  const cities = trip.cities.filter(isCity).map(readCity);
  const read = isIsoDate(trip.start) ? { cities, start: trip.start } : { cities };
  const list = trip.list;
  if (!isRecord(list) || !isListId(list.id) || typeof list.stamp !== "string") return read;
  const tie = { id: list.id, stamp: list.stamp };
  return { ...read, list: isIsoDate(list.tiedStart) ? { ...tie, tiedStart: list.tiedStart } : tie };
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
function withList<T, L extends { id: string }>(entries: T[], list: L): (T | L)[] {
  return entries.some((entry) => hasId(entry, list.id))
    ? entries.map((entry) => (hasId(entry, list.id) ? list : entry))
    : [...entries, list];
}

/** `list` as written over its stored `entry`: a write that doesn't mention the route settings
 * keeps the stored ones as stored, even ones this version can't read (from a newer version),
 * which reading has dropped from `list`. */
function overEntry(
  list: SavedCityList,
  written: WrittenList,
  entry: unknown,
): SavedCityList | (Omit<SavedCityList, "route"> & { route: unknown }) {
  if (written.route !== undefined || !isRecord(entry) || entry.route === undefined) return list;
  return { ...list, route: entry.route };
}

/** Whether another list has `list`'s name: by `nameKey` for a new list; for an update only by
 * lowercase, skipping lists already sharing its key, so older lists differing only in how an
 * accent is encoded stay updatable. */
function nameTaken(lists: SavedCityList[], list: SavedCityList, typed: string): boolean {
  const key = nameKey(list.name);
  const others = lists.filter((entry) => entry.id !== list.id);
  const stored = lists.find((entry) => entry.id === list.id);
  if (!stored) return others.some((entry) => nameKey(entry.name) === key);
  const lower = typed.trim().toLowerCase();
  const oldKey = nameKey(stored.name);
  return others.some(
    (entry) => entry.name.toLowerCase() === lower && nameKey(entry.name) !== oldKey,
  );
}

/** Saves a new list, or replaces the one with `id`. Throws `DuplicateListNameError` when
 * another list has the name (`nameTaken`), `ListTooLongError`, `InvalidListError`,
 * `SavedListsUnreadableError`, or the browser's error when it refuses. */
export function saveCityList(
  storage: CityStorage,
  { name, cities, start, route }: CityListDraft,
  id: string = crypto.randomUUID(),
): SavedCityList[] {
  const checked = checkedList({ id, name, cities, start, route });
  if (!checked.ok) {
    throw checked.problem === "tooLong" ? new ListTooLongError() : new InvalidListError();
  }
  const { entries, lists } = listsToChange(storage);
  const list = storedList(checked.list, lists.find((entry) => entry.id === id)?.route);
  if (nameTaken(lists, list, name)) throw new DuplicateListNameError();
  const stored = overEntry(
    list,
    checked.list,
    entries.find((entry) => hasId(entry, id)),
  );
  storage.setItem(LISTS_KEY, JSON.stringify(withList(entries, stored)));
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
