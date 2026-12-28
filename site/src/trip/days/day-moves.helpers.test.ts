import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import type { TripNight } from "@/trip/address/trip-url";
import { type PlannedStops, planStops } from "@/trip/days/day-ends";
import { joinedDays } from "@/trip/days/day-moves.helpers";
import { dayTimeline } from "@/trip/days/timeline";
import { tripDays } from "@/trip/days/trip-days.helpers";
import { stopRows } from "@/trip/stops/stop-rows.helpers";
import { tripSamples } from "@/trip/stops/stops";
import { city, countries, lookup, onMap, placeAt, straight } from "@/trip/stops/stops.fixture";

const t = createTranslator({ locale: "en", messages });

// A road at 100 km/h, 30 h unless said, with a town every hour, "T8" 8 h on.
const towns = (hours: number) =>
  Array.from({ length: hours - 1 }, (_, index) =>
    placeAt(`T${index + 1}`, (index + 1) * 100, 5_000),
  );
const night = (hours: number): TripNight => ({
  place: { id: `T${hours}`, name: `T${hours}`, country: "Croatia", ...onMap(hours * 100) },
  leg: 0,
});

function plan(drive: number[], nights: TripNight[] = [], hours = 30): PlannedStops {
  const points = straight(hours * 100);
  const samples = tripSamples(points, 100);
  return planStops(points, samples, lookup(samples, towns(hours), 100), {
    from: city("Start", 0),
    to: city("End", hours * 100),
    vias: [],
    countries,
    ferries: [],
    spacingKm: 100,
    drive,
    nights,
  });
}

const nightNames = ({ stops, overnights }: PlannedStops) =>
  overnights.map((index) => stops[index]?.name);

/** The days the view lists for a plan, with their header's join and long day warning. */
function headers(placed: PlannedStops, drive: number[]) {
  const timeline = dayTimeline(placed.stops, placed.overnights);
  const rows = stopRows(
    { stops: placed.stops, times: null, forecast: null, timeZone: "UTC", ticked: [] },
    t,
  );
  return tripDays(
    {
      stops: placed.stops,
      timeline,
      times: null,
      rows,
      drive,
      nights: placed.nights,
      canChoose: true,
    },
    t,
  ).map((day) => day.header);
}

describe("joining a day to the day before", () => {
  it("sets the day before's hours to cover both, later days keeping theirs, and drops the night between", () => {
    const placed = plan([8]);
    expect(nightNames(placed)).toEqual(["T8", "T16", "T24"]);
    const joined = joinedDays({ placed, nights: [], drive: [8], leaveAt: ["07:00", "09:00"] }, 2);
    // Day 3's 09:00 is day 2's now, and day 3 on still drive 8 h, not the joined day's 16.
    expect(joined).toEqual({ drive: [16, 8], nights: [], leaveAt: ["09:00"] });
    expect(nightNames(plan(joined?.drive ?? []))).toEqual(["T16", "T24"]);

    // On a 13 h road the joined day would reach the end within its hours' overrun, so it takes
    // the last hour in too, as the last day.
    const short = plan([6], [], 13);
    expect(nightNames(short)).toEqual(["T6", "T12"]);
    const whole = joinedDays(
      { placed: short, nights: [], drive: [6], leaveAt: ["07:00", "08:00"] },
      2,
    );
    // No hours or leaving time stays for a day the trip no longer has.
    expect(whole).toEqual({ drive: [13], nights: [], leaveAt: [] });
    const lastDay = plan([8], [], 16);
    expect(nightNames(lastDay)).toEqual(["T8"]);
    expect(joinedDays({ placed: lastDay, nights: [], drive: [8], leaveAt: ["09:00"] }, 2)).toEqual({
      drive: [16],
      nights: [],
      leaveAt: [],
    });
    expect(nightNames(plan(whole?.drive ?? [], [], 13))).toEqual([]);

    // A day ending at a chosen night, joined to the day before ending at another: that one goes,
    // and the joined day's hours reach the night without warning of a long day.
    const nights = [night(6), night(12)];
    const chosen = plan([8], nights);
    expect(nightNames(chosen)).toEqual(["T6", "T12", "T20", "T28"]);
    const both = joinedDays({ placed: chosen, nights, drive: [8], leaveAt: [] }, 2);
    expect(both).toEqual({ drive: [12, 8], nights: [nights[1]], leaveAt: [] });
    // Hours set longer than the joined day needs stay, as it ends at the night anyway.
    const longer = plan([14, 8], nights);
    expect(joinedDays({ placed: longer, nights, drive: [14, 8], leaveAt: [] }, 2)?.drive).toEqual([
      14, 8,
    ]);
    const after = plan(both?.drive ?? [], both?.nights);
    expect(nightNames(after)).toEqual(["T12", "T20", "T28"]);
    const days = headers(after, both?.drive ?? []);
    expect(days[0]?.longDay).toBeNull();
    expect(days[2]?.joinBack).toMatchObject({
      label: "Join day 2 and day 3 into one, dropping the night in T20",
      text: "Join day 2",
      refused: null,
    });
  });

  it("refuses a join that would drive past 16 h, saying why", () => {
    // Day 1 ends by its hours at T8, day 2 at the night chosen at T20: 20 h together.
    const nights = [night(20)];
    const placed = plan([8], nights);
    expect(nightNames(placed)).toEqual(["T8", "T20", "T28"]);
    expect(joinedDays({ placed, nights, drive: [8], leaveAt: [] }, 2)).toBeNull();
    expect(headers(placed, [8])[1]?.joinBack?.refused?.text).toBe(
      "Day 1 would drive 20 h 0 min, more than 16 h",
    );
    expect(headers(placed, [8])[0]?.joinBack).toBeNull();

    // Day 3 ends by its hours an hour short of the end, which day 2 and 3 joined would reach: it
    // takes that hour in too, past 16 h.
    const short = plan([8], [], 25);
    expect(nightNames(short)).toEqual(["T8", "T16", "T24"]);
    expect(joinedDays({ placed: short, nights: [], drive: [8], leaveAt: [] }, 3)).toBeNull();
    expect(headers(short, [8])[2]?.joinBack?.refused?.text).toBe(
      "Day 2 would drive 17 h 0 min, more than 16 h",
    );
  });
});
