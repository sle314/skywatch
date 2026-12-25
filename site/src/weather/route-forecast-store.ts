import { FAILED, type Fetched, fetchRouteForecast } from "@/weather/open-meteo";
import { type PlaceHours, placeKey, type Span, utcDays } from "@/weather/open-meteo.helpers";
import { dayHours, type MissingRequest, missingRequests } from "@/weather/route-forecast.helpers";
import {
  FRESH_MS,
  makeRoom,
  newRequest,
  type Request,
  settleAnswer,
  want,
} from "@/weather/shared-request";
import type { City, TimedWeather } from "@/weather/types";

/** Room for two very long trips' 16 days each; about 13 MB of hours at worst. */
export const PLACE_DAYS_KEPT = 6_000;

/** One place's hours over one UTC day, with its zone, being fetched or fetched by `request`. */
type Slot = { at: number; hours: Promise<Fetched<PlaceHours>>; request: Request };

/** A route's forecast: each place's hours over the days asked, and its zone where known. */
export interface RouteForecast {
  hours: TimedWeather[][];
  zones: (string | null)[];
}

type Place = Pick<City, "latitude" | "longitude">;

// Each place-day is asked once however many loads need it; failures are forgotten so a retry asks.
const slots = new Map<string, Slot>();

const slotKey = (place: string, day: number) => `${place}@${day}`;

/** Drops `request`'s slots: only its own, so a stale request ending late keeps the fresher slots
 * that replaced it. */
function dropSlotsOf(request: Request) {
  for (const [key, slot] of slots) if (slot.request === request) slots.delete(key);
}

/** Asks `group` in one request and puts a slot for each of its days a place lacks into `held`
 * and the cache at once, so a load arriving meanwhile shares the request. */
function ask(group: MissingRequest<Place>, now: number, held: Map<string, Slot>) {
  const request = newRequest();
  const settle = (result: Fetched<PlaceHours[]>) => {
    request.settled = true;
    // Never kept as empty days, so a retry asks.
    if (!result.ok) dropSlotsOf(request);
    return result;
  };
  const answer = settleAnswer(
    fetchRouteForecast(group.places, group.days, request.calledOff.signal, now),
    settle,
  );
  const days = utcDays(group.days);
  group.places.forEach((place, index) => {
    for (const day of days) {
      const key = slotKey(placeKey(place), day);
      // A day held between the first and last missing ones keeps its slot.
      if (held.has(key)) continue;
      const hours = answer.then((result): Fetched<PlaceHours> => {
        if (!result.ok) return result;
        const place = result.value[index];
        const value = {
          hours: dayHours(place?.hours ?? [], day),
          timeZone: place?.timeZone ?? null,
        };
        return { ok: true, value };
      });
      const slot: Slot = { at: now, hours, request };
      // Deleted first, as setting a held key keeps its old place in the use order.
      slots.delete(key);
      slots.set(key, slot);
      held.set(key, slot);
    }
  });
}

/** The hourly forecast at the places along a route over `days`, one entry per place in order,
 * cached per place and UTC day so only the place-days not yet held are asked; called off once
 * every caller still waiting for a request has aborted its `signal`. */
export async function loadRouteForecast(
  places: Place[],
  days: Span,
  { now = Date.now(), signal }: { now?: number; signal?: AbortSignal } = {},
): Promise<Fetched<RouteForecast>> {
  const dayList = utcDays(days);
  // The slots this load answers from, kept here so an eviction later never takes their hours.
  const held = new Map<string, Slot>();
  for (const place of places) {
    for (const day of dayList) {
      const key = slotKey(placeKey(place), day);
      const slot = slots.get(key);
      if (held.has(key) || !slot || now - slot.at >= FRESH_MS) continue;
      // Map order is use order, so the least recently used come first when making room.
      slots.delete(key);
      slots.set(key, slot);
      held.set(key, slot);
    }
  }
  for (const group of missingRequests(places, days, (place, day) =>
    held.has(slotKey(place, day)),
  )) {
    ask(group, now, held);
  }
  makeRoom(slots, now, PLACE_DAYS_KEPT);
  for (const request of new Set([...held.values()].map((slot) => slot.request))) {
    want(request, signal, () => dropSlotsOf(request));
  }

  const answers = await Promise.all(
    places.map((place) =>
      Promise.all(dayList.map((day) => held.get(slotKey(placeKey(place), day))?.hours ?? FAILED)),
    ),
  );
  const fetched = answers.flat();
  if (fetched.some((result) => !result.ok && !result.aborted)) return FAILED;
  if (fetched.some((result) => !result.ok)) return { ok: false, aborted: true };
  const byPlace = answers.map((days) => days.flatMap((day) => (day.ok ? [day.value] : [])));
  return {
    ok: true,
    value: {
      hours: byPlace.map((days) => days.flatMap((day) => day.hours)),
      zones: byPlace.map((days) => days.find((day) => day.timeZone)?.timeZone ?? null),
    },
  };
}
