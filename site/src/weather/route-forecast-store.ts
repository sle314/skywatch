import { tabStorage } from "@/shared/page-storage";
import { FAILED, type Fetched, fetchRouteForecast } from "@/weather/open-meteo";
import { type PlaceHours, placeKey, type Span, utcDays } from "@/weather/open-meteo.helpers";
import { dayHours, type MissingRequest, missingRequests } from "@/weather/route-forecast.helpers";
import { keepSlots, keptSlots } from "@/weather/route-forecast-keep";
import {
  decodeSlot,
  encodeSlot,
  isFresh,
  type KeptSlot,
  pruned,
  ROUTE_FRESH_MS,
} from "@/weather/route-forecast-keep.helpers";
import { makeRoom, newRequest, type Request, settleAnswer, want } from "@/weather/shared-request";
import type { City, TimedWeather } from "@/weather/types";

/** Room for two very long trips' 16 days each; about 14 MB of hours at worst. */
export const PLACE_DAYS_KEPT = 6_000;

/** One place's hours over one UTC day, with its zone, being fetched or fetched by `request`;
 * `value` once it is in. */
type Slot = {
  at: number;
  day: number;
  hours: Promise<Fetched<PlaceHours>>;
  request: Request;
  value?: PlaceHours;
};

/** A route's forecast: each place's hours over the days asked, and its zone where known. */
export interface RouteForecast {
  hours: TimedWeather[][];
  zones: (string | null)[];
}

type Place = Pick<City, "latitude" | "longitude">;

// Each place-day is asked once however many loads need it; failures are forgotten so a retry asks.
const slots = new Map<string, Slot>();

const slotKey = (place: string, day: number) => `${place}@${day}`;

let restored = false;

// One answered request for every restored slot: only a request still on its way is ever called
// off or has its slots dropped.
const RESTORED: Request = { ...newRequest(), settled: true };

/** Puts the place-days this tab kept before a reload back in the cache, timed from when they were
 * asked, so they go stale as if the page had stayed open. */
function restoreKept(now: number) {
  if (restored) return;
  restored = true;
  for (const [key, kept] of Object.entries(keptSlots())) {
    // A key naming another day than its hours' could only come from a record edited by hand.
    if (!isFresh(kept.at, now) || !key.endsWith(`@${kept.d}`)) continue;
    const value = decodeSlot(kept);
    slots.set(key, {
      at: kept.at,
      day: kept.d,
      hours: Promise.resolve({ ok: true, value }),
      request: RESTORED,
      value,
    });
  }
}

let keepAt: number | null = null;

/** Keeps the fresh place-days in this tab once the answers settling now are all in: one write
 * however many settle in the same task, as the record can reach about a million characters. */
function keepSoon(now: number) {
  const scheduled = keepAt !== null;
  keepAt = Math.max(keepAt ?? now, now);
  if (scheduled) return;
  setTimeout(() => {
    const at = keepAt ?? now;
    keepAt = null;
    const storage = tabStorage();
    if (!storage) return;
    const answered: Record<string, Slot & { value: PlaceHours }> = {};
    for (const [key, slot] of slots) if (slot.value) answered[key] = { ...slot, value: slot.value };
    // Cut before encoding, as the cache can hold four times what is kept.
    const kept: Record<string, KeptSlot> = {};
    for (const [key, slot] of Object.entries(pruned(answered, at))) {
      kept[key] = encodeSlot(slot.at, slot.day, slot.value);
    }
    keepSlots(kept, storage);
  }, 0);
}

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
        slot.value = value;
        keepSoon(now);
        return { ok: true, value };
      });
      const slot: Slot = { at: now, day, hours, request };
      // Deleted first, as setting a held key keeps its old place in the use order.
      slots.delete(key);
      slots.set(key, slot);
      held.set(key, slot);
    }
  });
}

/** The hourly forecast at the places along a route over `days`, one entry per place in order,
 * cached per place and UTC day so only the place-days not yet held are asked; called off once
 * every caller still waiting for a request has aborted its `signal`. `fresh` asks every place-day
 * again, however recently it was asked, the answer replacing what is held. */
export async function loadRouteForecast(
  places: Place[],
  days: Span,
  {
    now = Date.now(),
    signal,
    fresh = false,
  }: { now?: number; signal?: AbortSignal; fresh?: boolean } = {},
): Promise<Fetched<RouteForecast>> {
  restoreKept(now);
  const dayList = utcDays(days);
  // The slots this load answers from, kept here so an eviction later never takes their hours.
  const held = new Map<string, Slot>();
  for (const place of places) {
    for (const day of dayList) {
      const key = slotKey(placeKey(place), day);
      const slot = slots.get(key);
      if (fresh || held.has(key) || !slot || !isFresh(slot.at, now)) continue;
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
  makeRoom(slots, now, PLACE_DAYS_KEPT, ROUTE_FRESH_MS);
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
