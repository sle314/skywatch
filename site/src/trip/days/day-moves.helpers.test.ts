import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import type { TripNight } from "@/trip/address/trip-url";
import { type PlannedStops, planStops } from "@/trip/days/day-ends";
import { joinedDays, movedBack } from "@/trip/days/day-moves.helpers";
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

/** The days the view lists for a plan. */
function listed(placed: PlannedStops, drive: number[], freeNights = 14) {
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
      freeNights,
    },
    t,
  );
}

const headers = (placed: PlannedStops, drive: number[]) =>
  listed(placed, drive).map((day) => day.header);

describe("joining a day to the day before", () => {
  it("sets the day before's hours to cover both, later days keeping theirs, and drops the night between", () => {
    const placed = plan([8]);
    expect(nightNames(placed)).toEqual(["T8", "T16", "T24"]);
    const joined = joinedDays(
      { placed, nights: [], drive: [8], leaveAt: ["07:00", "09:00"], viaPlaces: [] },
      2,
    );
    // Day 3's 09:00 is day 2's now, and day 3 on still drive 8 h, not the joined day's 16.
    expect(joined).toEqual({ drive: [16, 8], nights: [], leaveAt: ["09:00"] });
    expect(nightNames(plan(joined?.drive ?? []))).toEqual(["T16", "T24"]);

    // On a 13 h road the joined day would reach the end within its hours' overrun, so it takes
    // the last hour in too, as the last day.
    const short = plan([6], [], 13);
    expect(nightNames(short)).toEqual(["T6", "T12"]);
    const whole = joinedDays(
      { placed: short, nights: [], drive: [6], leaveAt: ["07:00", "08:00"], viaPlaces: [] },
      2,
    );
    // No hours or leaving time stays for a day the trip no longer has.
    expect(whole).toEqual({ drive: [13], nights: [], leaveAt: [] });
    const lastDay = plan([8], [], 16);
    expect(nightNames(lastDay)).toEqual(["T8"]);
    expect(
      joinedDays({ placed: lastDay, nights: [], drive: [8], leaveAt: ["09:00"], viaPlaces: [] }, 2),
    ).toEqual({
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
    const both = joinedDays({ placed: chosen, nights, drive: [8], leaveAt: [], viaPlaces: [] }, 2);
    expect(both).toEqual({ drive: [12, 8], nights: [nights[1]], leaveAt: [] });
    // Hours set longer than the joined day needs stay, as it ends at the night anyway.
    const longer = plan([14, 8], nights);
    expect(
      joinedDays({ placed: longer, nights, drive: [14, 8], leaveAt: [], viaPlaces: [] }, 2)?.drive,
    ).toEqual([14, 8]);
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
    expect(joinedDays({ placed, nights, drive: [8], leaveAt: [], viaPlaces: [] }, 2)).toBeNull();
    expect(headers(placed, [8])[1]?.joinBack?.refused?.text).toBe(
      "Can't join days 1 and 2: together they'd drive 20 h 0 min, more than 16 h a day",
    );
    expect(headers(placed, [8])[0]?.joinBack).toBeNull();

    // Day 3 ends by its hours an hour short of the end, which day 2 and 3 joined would reach: it
    // takes that hour in too, past 16 h.
    const short = plan([8], [], 25);
    expect(nightNames(short)).toEqual(["T8", "T16", "T24"]);
    expect(
      joinedDays({ placed: short, nights: [], drive: [8], leaveAt: [], viaPlaces: [] }, 3),
    ).toBeNull();
    expect(headers(short, [8])[2]?.joinBack?.refused?.text).toBe(
      "Can't join days 2 and 3: together they'd drive 17 h 0 min, more than 16 h a day",
    );
  });
});

describe("moving a town back a day", () => {
  it("moves a town and the stops before it into the day before, which then ends there", () => {
    // Day 1 ends at the night chosen at T6, day 2 by its hours at T14.
    const nights = [night(6)];
    const placed = plan([8], nights);
    expect(nightNames(placed)).toEqual(["T6", "T14", "T22"]);
    const t10 = placed.stops.findIndex((stop) => stop.name === "T10");
    const moved = movedBack({ placed, nights, drive: [8], leaveAt: [], viaPlaces: [] }, t10);
    // Day 1's hours grow to reach T10, day 2 on keeping 8 h; the night at T6 gives way.
    expect(moved?.drive).toEqual([10, 8]);
    expect(moved?.nights.map((chosen) => chosen.place.name)).toEqual(["T10"]);
    const after = plan(moved?.drive ?? [], moved?.nights);
    expect(nightNames(after)).toEqual(["T10", "T18", "T26"]);
    expect(headers(after, moved?.drive ?? [])[0]?.longDay).toBeNull();

    // Day 2 starts where day 1's hours ended, within 16 h of the night chosen at T14, which would
    // end day 1 instead: T6 becomes a chosen night too, so day 2 runs from it to T14.
    const hoursOnly = plan([6]);
    expect(nightNames(hoursOnly)).toEqual(["T6", "T12", "T18", "T24"]);
    const t14 = hoursOnly.stops.findIndex((stop) => stop.name === "T14");
    const held = movedBack(
      { placed: hoursOnly, nights: [], drive: [6], leaveAt: [], viaPlaces: [] },
      t14,
    );
    expect(held?.nights.map((chosen) => chosen.place.name)).toEqual(["T6", "T14"]);
    expect(held?.drive).toEqual([6, 8, 6]);
    expect(nightNames(plan(held?.drive ?? [], held?.nights))).toEqual(["T6", "T14", "T20", "T26"]);
    // Two nights to choose, so one free night isn't enough.
    const t14Row = (freeNights: number) =>
      listed(hoursOnly, [6], freeNights)[2]?.rows.find((row) => row.name === "T14")?.moveBack;
    expect(t14Row(2)?.disabled).toBe(false);
    expect(t14Row(1)?.disabled).toBe(true);
    // Hours already reaching it stay as set.
    const longer = plan([12], nights);
    const t10Longer = longer.stops.findIndex((stop) => stop.name === "T10");
    expect(
      movedBack({ placed: longer, nights, drive: [12], leaveAt: [], viaPlaces: [] }, t10Longer)
        ?.drive,
    ).toEqual([12]);

    // With every night taken and none ending day 1 to give way, the button is off, as the moon.
    const full = plan([8]);
    const row = (days: ReturnType<typeof listed>) =>
      days[1]?.rows.find((listedRow) => listedRow.name === "T10")?.moveBack;
    expect(row(listed(full, [8]))).toEqual({
      label: "Move T10 and the stops before it into day 1",
      disabled: false,
    });
    expect(row(listed(full, [8], 0))?.disabled).toBe(true);
    const fourteen = Array.from({ length: 14 }, () => night(6));
    const fullPlan = { placed: full, nights: fourteen, drive: [8], leaveAt: [], viaPlaces: [] };
    expect(
      movedBack(
        fullPlan,
        full.stops.findIndex((stop) => stop.name === "T10"),
      ),
    ).toBeNull();
  });
});
