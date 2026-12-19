import { isRecord } from "@/shared/json";
import type { City } from "@/weather/types";

/** The parts of `localStorage` used here, so tests can hand in a fake. */
export type CityStorage = Pick<Storage, "getItem" | "setItem">;

export interface SavedCityList {
  id: string;
  name: string;
  cities: City[];
}

export const MAX_LIST_NAME = 80;

const CITIES_KEY = "weather-cities";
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

/** The cities being looked at, as last left; anything unreadable is dropped. */
export function loadCities(storage: CityStorage): City[] {
  return (readArray(storage, CITIES_KEY) ?? []).filter(isCity);
}

export function saveCities(storage: CityStorage, cities: City[]): void {
  storage.setItem(CITIES_KEY, JSON.stringify(cities));
}

/** The entries that are whole lists; one that isn't is skipped, not the others. */
function readableLists(entries: unknown[]): SavedCityList[] {
  return entries.filter((entry, index): entry is SavedCityList => {
    if (isSavedList(entry)) return true;
    console.warn("saved_list_invalid", { index });
    return false;
  });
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
  name: string,
  cities: City[],
  id: string = crypto.randomUUID(),
): SavedCityList[] {
  const trimmed = validName(name);
  if (trimmed === null || cities.length === 0) throw new Error("invalid_city_list");
  const list = { id, name: trimmed, cities: cities.map((city) => ({ ...city })) };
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

/** A copy of the list's cities, so changing them never changes the saved list. */
export function recallCityList(list: SavedCityList): City[] {
  return list.cities.map((city) => ({ ...city }));
}

export function reverseCities(cities: City[]): City[] {
  return cities.toReversed();
}

/** The cities with the one with id `from` moved to where the one with id `to` is. */
export function moveCity(cities: City[], from: string, to: string): City[] {
  const fromIndex = cities.findIndex((city) => city.id === from);
  const toIndex = cities.findIndex((city) => city.id === to);
  const moving = cities[fromIndex];
  if (!moving || toIndex === -1 || fromIndex === toIndex) return cities;
  const rest = cities.toSpliced(fromIndex, 1);
  return rest.toSpliced(toIndex, 0, moving);
}

/** Adds a city at the end unless it is already in the list. */
export function addCity(cities: City[], city: City): City[] {
  return cities.some((entry) => entry.id === city.id) ? cities : [...cities, city];
}

export function removeCity(cities: City[], id: string): City[] {
  return cities.filter((city) => city.id !== id);
}
