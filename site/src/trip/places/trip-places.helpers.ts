import { MAX_VIAS, type TripSettings } from "@/trip/address/trip-url";
import type { City } from "@/weather/types";

export type Places = Pick<TripSettings, "from" | "vias" | "to">;

/** Just a trip's places, so nothing else it carries rides along with them. */
export const placesOf = ({ from, vias, to }: Places): Places => ({ from, vias, to });

/** Whether two places are at the same spot, or both unset. */
export const sameSpot = (a: City | null, b: City | null) =>
  a?.latitude === b?.latitude && a?.longitude === b?.longitude;

/** Whether two lists of places to pass hold the same spots in the same order. */
export const sameVias = (a: City[], b: City[]) =>
  a.length === b.length && a.every((city, index) => sameSpot(city, b[index] ?? null));

/** Whether a trip's start, places to pass (in order) and end are each at the same spot. */
export const samePlaces = (a: Places, b: Places) =>
  sameSpot(a.from, b.from) && sameVias(a.vias, b.vias) && sameSpot(a.to, b.to);

/** "Zagreb, Croatia" */
export function placeText(place: City): string {
  return place.country ? `${place.name}, ${place.country}` : place.name;
}

/** A place to pass in the form, with a key of the form's own: the same place may be passed
 * twice, and geocoding gives both the same id, so the key tells them apart. */
export interface DraftVia {
  key: string;
  city: City;
}

/** The places being chosen in the form, and the number the next place to pass is keyed with. */
export interface Draft {
  from: City | null;
  vias: DraftVia[];
  to: City | null;
  next: number;
}

/** `places` as the form's draft, its places to pass keyed on from `next`. */
export function keyedPlaces(places: Places, next: number): Draft {
  return {
    from: places.from,
    to: places.to,
    vias: places.vias.map((city, index) => ({ key: `via-${next + index}`, city })),
    next: next + places.vias.length,
  };
}

/** The draft's places alone, as the rest of the trip reads them. */
export const draftPlaces = ({ from, vias, to }: Draft): Places => ({
  from,
  vias: vias.map((via) => via.city),
  to,
});

/** Whether a trip passing this many places can take no more: the address keeps no more. */
export const viasFull = (count: number) => count >= MAX_VIAS;

/** The draft with `city` passed last; as it was when it passes as many places as a trip can. */
export const withVia = (draft: Draft, city: City): Draft =>
  viasFull(draft.vias.length)
    ? draft
    : { ...draft, vias: [...draft.vias, { key: `via-${draft.next}`, city }], next: draft.next + 1 };

/** The draft without the place to pass keyed `key`. */
export const withoutVia = (draft: Draft, key: string): Draft => ({
  ...draft,
  vias: draft.vias.filter((via) => via.key !== key),
});

/** The draft with `city` passed in place of the place to pass keyed `key`. */
export const withViaReplaced = (draft: Draft, key: string, city: City): Draft => ({
  ...draft,
  vias: draft.vias.map((via) => (via.key === key ? { key, city } : via)),
});

/** The draft with the place to pass keyed `key` moved one place earlier (-1) or later (1); as
 * it was when already first or last. */
export function movedVia(draft: Draft, key: string, step: -1 | 1): Draft {
  const from = draft.vias.findIndex((via) => via.key === key);
  const to = from + step;
  const moving = draft.vias[from];
  if (!moving || to < 0 || to >= draft.vias.length) return draft;
  const vias = draft.vias.filter((via) => via.key !== key);
  vias.splice(to, 0, moving);
  return { ...draft, vias };
}

/** More places to pass than this, and the order is easy to get wrong. */
const EASY_VIAS = 5;

/** Whether the form warns that this many places to pass get complicated. */
export const viaWarning = (count: number) => count > EASY_VIAS;

/** The trip the other way round: start and destination swapped, the places to pass reversed,
 * so it passes the same places on the same road. */
export const swappedPlaces = <T extends { from: City | null; vias: unknown[]; to: City | null }>(
  draft: T,
): T => ({ ...draft, from: draft.to, to: draft.from, vias: draft.vias.toReversed() });
