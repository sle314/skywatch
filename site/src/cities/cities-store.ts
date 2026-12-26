import { CITIES_KEY, storedTrip } from "@/cities/city-lists";
import { tripOf, type WorkingTrip } from "@/cities/working-trip";
import { createStoredChoice } from "@/shared/stored-choice";

const NONE: WorkingTrip = { cities: [] };

function tripFromText(text: string | null): WorkingTrip {
  const { cities, start, list } = storedTrip(text);
  return tripOf(cities, start, list);
}

/** The working trip, shared by every page that shows it. */
export const citiesStore = createStoredChoice<WorkingTrip>({
  key: CITIES_KEY,
  parse: tripFromText,
  format: (trip) => JSON.stringify(trip),
  empty: NONE,
  logEvents: { readFailed: "cities_read_failed", saveFailed: "cities_save_failed" },
});
