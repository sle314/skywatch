import { instantDate, instantTime, laterDate } from "@/i18n/format";

// Links to look for a bed near a night's stop. Plain search addresses: no affiliate ids, keys or
// guest counts, so each site's own defaults apply.

/** An arrival before this hour is the night before's booking: a 01:30 arrival needs the bed
 * from the evening before. */
export const EARLY_ARRIVAL_HOUR = 6;

/** The nights a stay books, as calendar days ("2026-12-20"). */
export interface NightStay {
  checkIn: string;
  checkOut: string;
}

export type SleepSite = "booking" | "maps" | "airbnb";

/** The booking dates for a night at a stop reached at `arrival` and left at `leaves`: in on the
 * arrival's day (the day before for an arrival in the small hours), out on the leaving day, at
 * least the day after. Counted on `timeZone`, the clock the whole trip is planned on (the
 * viewer's, as the departure and each day's leaving time are set on it, and a stop's own zone
 * isn't known), so the dates agree with the day headings and the "Night in" line. */
export function nightStay(arrival: number, leaves: number, timeZone?: string): NightStay {
  const arrivalDay = instantDate(arrival, timeZone);
  const early = Number(instantTime(arrival, timeZone).slice(0, 2)) < EARLY_ARRIVAL_HOUR;
  const checkIn = early ? laterDate(arrivalDay, -1) : arrivalDay;
  const leavingDay = instantDate(leaves, timeZone);
  return { checkIn, checkOut: leavingDay > checkIn ? leavingDay : laterDate(checkIn, 1) };
}

/** Each site's search for places to stay at `place` ("Lyon, France"), for `stay`'s nights when
 * known; `mapsQuery` is Google Maps' search text, as Maps takes no dates. Without a place (a km
 * mark), Google Maps alone. */
export function sleepLinks(
  place: string | null,
  stay: NightStay | null,
  mapsQuery: string,
): { site: SleepSite; href: string }[] {
  const dates: Record<string, string> = stay
    ? { checkin: stay.checkIn, checkout: stay.checkOut }
    : {};

  const maps = new URL("https://www.google.com/maps/search/");
  maps.search = new URLSearchParams({ api: "1", query: mapsQuery }).toString();
  if (place === null) return [{ site: "maps", href: maps.href }];

  const booking = new URL("https://www.booking.com/searchresults.html");
  booking.search = new URLSearchParams({ ss: place, ...dates }).toString();

  const links: { site: SleepSite; href: string }[] = [
    { site: "booking", href: booking.href },
    { site: "maps", href: maps.href },
  ];
  // A place named "." or ".." would read as a step up the address, past the search.
  const segment = encodeURIComponent(place);
  if (segment !== "." && segment !== "..") {
    const airbnb = new URL(`https://www.airbnb.com/s/${segment}/homes`);
    airbnb.search = new URLSearchParams(dates).toString();
    links.push({ site: "airbnb", href: airbnb.href });
  }
  return links;
}
