import { describe, expect, it } from "vitest";
import {
  dialogEntry,
  hourMarks,
  isDialogEntry,
  offsetLabel,
  type TownOpening,
  townDays,
  townDialogView,
  zoneOffsetSeconds,
} from "@/forecast/town-dialog.helpers";
import { laterDate } from "@/i18n/format";
import type { DayForecast, HourForecast, PlaceForecast } from "@/weather/types";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}:${Object.values(values).join("|")}` : key;
const calm: HourForecast = {
  hour: 0,
  temperature: 10,
  feelsLike: 9,
  dewPoint: 5,
  code: 0,
  humidity: 70,
  precipitationProbability: 0,
  precipitation: 0,
  windSpeed: 5,
  windGusts: 10,
  windDirection: 180,
  pressure: 1015,
  cloudCover: 0,
  visibility: 20,
  uvIndex: 0,
};
const hoursTo = (last: number) =>
  Array.from({ length: last + 1 }, (_, hour) => ({ ...calm, hour }));
const forecastDays = (count: number): DayForecast[] =>
  Array.from({ length: count }, (_, index) => ({
    date: laterDate("2026-12-19", index),
    periods: [],
    hours: hoursTo(23),
  }));
/** A forecast whose hours are labelled with `utcOffsetSeconds`, its zone unknown unless given. */
const labelled = (
  utcOffsetSeconds: number | null,
  days: DayForecast[],
  timeZone: string | null = null,
): PlaceForecast => ({ utcOffsetSeconds, timeZone, days });
const lisbon = {
  id: "38.7167,-9.1333",
  name: "Lisbon",
  country: "Portugal",
  latitude: 38.7,
  longitude: -9.1,
};
const opening: TownOpening = {
  place: lisbon,
  km: null,
  kmMark: false,
  timed: null,
  marks: [],
  date: null,
  reach: null,
  opener: null,
};

describe("offsetLabel", () => {
  it("writes an offset as a clock reads it", () => {
    expect(offsetLabel(0)).toBe("UTC");
    expect(offsetLabel(3600)).toBe("UTC+01:00");
    expect(offsetLabel(19800)).toBe("UTC+05:30");
    expect(offsetLabel(20700)).toBe("UTC+05:45");
    expect(offsetLabel(-18000)).toBe("UTC\u221205:00");
  });
});

describe("zoneOffsetSeconds", () => {
  it("reads a zone's offset at an instant, a daylight saving change included", () => {
    expect(zoneOffsetSeconds(Date.UTC(2027, 2, 27, 12), "Europe/Berlin")).toBe(3600);
    expect(zoneOffsetSeconds(Date.UTC(2027, 2, 29, 12), "Europe/Berlin")).toBe(7200);
    expect(zoneOffsetSeconds(Date.UTC(2026, 11, 19), "Asia/Kolkata")).toBe(19800);
    expect(zoneOffsetSeconds(Date.UTC(2026, 11, 19), "America/New_York")).toBe(-18000);
    expect(zoneOffsetSeconds(Date.UTC(2026, 11, 19), "UTC")).toBe(0);
  });
});

describe("isDialogEntry", () => {
  it("tells the dialog's history entry, with the router's state beside it, from others", () => {
    expect(isDialogEntry({ ...dialogEntry(), __NA: true })).toBe(true);
    expect(isDialogEntry({ __NA: true })).toBe(false);
    expect(isDialogEntry(null)).toBe(false);
    expect(isDialogEntry("townDialog")).toBe(false);
  });

  it("hands out a new state each time, as the router writes into it", () => {
    expect(dialogEntry()).not.toBe(dialogEntry());
  });
});

describe("townDays", () => {
  const days = forecastDays(16);

  it("shows ten days by default", () => {
    expect(townDays(days, [], [null, null])).toBe(10);
  });

  it("stretches to reach an asked or marked day", () => {
    expect(townDays(days, [], ["2026-12-30"])).toBe(12);
    expect(
      townDays(days, [{ date: "2027-01-01", hour: 10, label: "Arrive", tag: "Arrive" }], [null]),
    ).toBe(14);
    expect(townDays(days, [], ["2026-12-20"])).toBe(10);
  });

  it("keeps reaching the day it opened on once that day is closed", () => {
    expect(townDays(days, [], ["2027-01-01", null])).toBe(14);
  });

  it("stretches no further than the forecast, nor for a day it lacks", () => {
    expect(townDays(days, [], ["2027-02-01"])).toBe(10);
    expect(townDays(forecastDays(20), [], ["2027-01-07"])).toBe(16);
  });
});

describe("townDialogView", () => {
  const forecast = (utcOffsetSeconds: number | null) => labelled(utcOffsetSeconds, []);
  const viewer = (offsetSeconds: number, zone?: string) => ({ offsetSeconds, zone });

  it("names the town and its country, with no trip lines from Compare", () => {
    expect(townDialogView(opening, null, viewer(3600), t)).toEqual({
      title: "Lisbon",
      country: "Portugal",
      lines: [],
      marks: [],
      hoursNote: null,
    });
  });

  it("says how far along the route, a km mark's note, and a missing departure", () => {
    const route = { ...opening, km: 255, timed: true };
    expect(townDialogView(route, null, viewer(3600), t).lines).toEqual(["town.km:255"]);
    expect(townDialogView({ ...route, kmMark: true }, null, viewer(3600), t).lines).toEqual([
      "town.kmMark:255",
    ]);
    expect(townDialogView({ ...route, timed: false }, null, viewer(3600), t).lines).toEqual([
      "town.km:255",
      "town.noDeparture",
    ]);
  });

  it("marks the arrival and says one before the forecast's first day", () => {
    const newYork = labelled(-18000, forecastDays(16).slice(1));
    const before = { ...opening, marks: [{ kind: "arrive" as const, at: Date.UTC(2026, 11, 20) }] };
    const view = townDialogView(before, newYork, viewer(3600, "Europe/Zagreb"), t);
    expect(view.marks).toEqual([]);
    expect(view.lines).toEqual([
      "town.beforeForecast:town.arriveOn:Sun, Dec 20|town.withLocal:01:00|19:00",
    ]);
  });

  it("notes the town's clock only when it differs from the viewer's", () => {
    expect(townDialogView(opening, forecast(0), viewer(3600), t).hoursNote).toBe(
      "town.hoursIn:UTC",
    );
    expect(townDialogView(opening, forecast(3600), viewer(3600), t).hoursNote).toBeNull();
    expect(townDialogView(opening, forecast(null), viewer(3600), t).hoursNote).toBeNull();
  });

  it("notes the rows' clock when a marked time is past a change of the town's clock", () => {
    // Asked in Berlin's winter time (UTC+1), arriving after clocks go forward on Mar 28, 2027.
    const days = forecastDays(16).map((day, index) => ({
      ...day,
      date: laterDate("2027-03-20", index),
    }));
    const asked = labelled(3600, days, "Europe/Berlin");
    const at = (day: number) => [{ kind: "arrive" as const, at: Date.UTC(2027, 2, day, 8, 40) }];
    const berliner = viewer(3600, "Europe/Berlin");
    expect(townDialogView({ ...opening, marks: at(29) }, asked, berliner, t).hoursNote).toBe(
      "town.hoursIn:UTC+01:00",
    );
    expect(townDialogView({ ...opening, marks: at(27) }, asked, berliner, t).hoursNote).toBeNull();
  });

  it("says the day of a placed mark", () => {
    const marks = [{ kind: "arrive" as const, at: Date.UTC(2026, 11, 19, 9, 40) }];
    const december = labelled(3600, forecastDays(16));
    const view = townDialogView({ ...opening, marks }, december, viewer(3600, "Europe/Zagreb"), t);
    expect(view.marks).toEqual([
      { date: "2026-12-19", hour: 11, label: "town.arrive:10:40", tag: "town.arrive:10:40" },
    ]);
    expect(view.lines).toEqual(["town.arriveOn:Sat, Dec 19|10:40"]);
  });
});

describe("hourMarks", () => {
  const zagreb = "Europe/Zagreb";
  const december = forecastDays(16);
  // 10:40 in Zagreb (UTC+1) on Saturday, Dec 19.
  const arrival = Date.UTC(2026, 11, 19, 9, 40);
  const arrive = (at: number) => [{ kind: "arrive" as const, at }];

  it("marks the town's hour nearest the arrival, labelled in both clocks", () => {
    expect(hourMarks(arrive(arrival), labelled(0, december), t, zagreb)).toEqual([
      {
        status: "placed",
        mark: {
          date: "2026-12-19",
          hour: 10,
          label: "town.arrive:town.withLocal:10:40|09:40",
          tag: "town.arrive:town.localTime:09:40",
        },
        line: "town.arriveOn:Sat, Dec 19|town.withLocal:10:40|09:40",
      },
    ]);
  });

  it("tags a card in the town's clock when its day is not the viewer's", () => {
    // 23:30 Saturday in Zagreb (UTC+1) is 01:30 Sunday in Istanbul (UTC+3): Sunday's card.
    const [place] = hourMarks(
      arrive(Date.UTC(2026, 11, 19, 22, 30)),
      labelled(10800, december, "Europe/Istanbul"),
      t,
      zagreb,
    );
    expect(place?.mark).toEqual({
      date: "2026-12-20",
      hour: 2,
      label: "town.arrive:town.withLocal:23:30|01:30",
      tag: "town.arrive:town.localTime:01:30",
    });
  });

  it("leaves out the town's clock when it reads the same", () => {
    const [place] = hourMarks(arrive(arrival), labelled(3600, december), t, zagreb);
    expect(place?.mark).toEqual({
      date: "2026-12-19",
      hour: 11,
      label: "town.arrive:10:40",
      tag: "town.arrive:10:40",
    });
  });

  it("puts a mark past the viewer's midnight on the town's day", () => {
    // 00:10 Sunday in Zagreb is 23:10 Saturday in Lisbon.
    const [late] = hourMarks(
      arrive(Date.UTC(2026, 11, 19, 23, 10)),
      labelled(0, december),
      t,
      zagreb,
    );
    expect(late?.mark).toMatchObject({ date: "2026-12-19", hour: 23 });
  });

  it("keeps a mark near the town's midnight on its own day's last hour", () => {
    // 23:40 in Lisbon would round to Sunday 00:00.
    const [late] = hourMarks(
      arrive(Date.UTC(2026, 11, 19, 23, 40)),
      labelled(0, december),
      t,
      zagreb,
    );
    expect(late?.mark).toMatchObject({ date: "2026-12-19", hour: 23 });
    // On the forecast's last day too, rather than past it.
    const [last] = hourMarks(
      arrive(Date.UTC(2027, 0, 3, 23, 40)),
      labelled(0, december),
      t,
      zagreb,
    );
    expect(last).toMatchObject({ status: "placed", mark: { date: "2027-01-03", hour: 23 } });
  });

  describe("across a daylight saving change", () => {
    const berlin = "Europe/Berlin";
    const from = (date: string) =>
      forecastDays(16).map((day, index) => ({ ...day, date: laterDate(date, index) }));
    // Clocks go forward on Mar 28, 2027 and back on Oct 31; a forecast asked before either
    // labels all its hours with the offset of the day it was asked.
    const spring = from("2027-03-20");
    const autumn = from("2027-10-25");

    it("picks the row by the forecast's fixed offset, read in the town's own clock", () => {
      // 10:40 in Berlin (UTC+2) on Mar 29 is 09:40 in the forecast's UTC+1 labels.
      const asked = labelled(3600, spring, berlin);
      const [place] = hourMarks(arrive(Date.UTC(2027, 2, 29, 8, 40)), asked, t, berlin);
      expect(place?.mark).toEqual({
        date: "2027-03-29",
        hour: 10,
        label: "town.arrive:10:40",
        tag: "town.arrive:10:40",
      });
    });

    it("leaves out the town's clock when it and the viewer's read the same after falling back", () => {
      // 10:40 in Berlin (UTC+1) on Nov 1 is 11:40 in the forecast's UTC+2 labels.
      const asked = labelled(7200, autumn, berlin);
      const [place] = hourMarks(arrive(Date.UTC(2027, 10, 1, 9, 40)), asked, t, berlin);
      expect(place?.mark).toEqual({
        date: "2027-11-01",
        hour: 12,
        label: "town.arrive:10:40",
        tag: "town.arrive:10:40",
      });
    });

    it("gives another zone's town its clock after the change, not the fixed offset's", () => {
      // 10:40 in Berlin is 09:40 in Lisbon (UTC+1 from Mar 28), 08:40 in the forecast's labels.
      const asked = labelled(0, spring, "Europe/Lisbon");
      const [place] = hourMarks(arrive(Date.UTC(2027, 2, 29, 8, 40)), asked, t, berlin);
      expect(place?.mark).toEqual({
        date: "2027-03-29",
        hour: 9,
        label: "town.arrive:town.withLocal:10:40|09:40",
        tag: "town.arrive:town.localTime:09:40",
      });
    });

    it("falls back to the fixed offset's clock when the town's zone is not known", () => {
      const [place] = hourMarks(
        arrive(Date.UTC(2027, 2, 29, 8, 40)),
        labelled(3600, spring),
        t,
        berlin,
      );
      expect(place?.line).toBe("town.arriveOn:Mon, Mar 29|town.withLocal:10:40|09:40");
    });
  });

  it("rounds the town's own minutes in a half-hour zone", () => {
    // 11:05 in Zagreb is 15:35 in Kolkata (UTC+05:30): the 16:00 row.
    const [place] = hourMarks(
      arrive(Date.UTC(2026, 11, 19, 10, 5)),
      labelled(19800, december),
      t,
      zagreb,
    );
    expect(place?.mark).toMatchObject({ date: "2026-12-19", hour: 16 });
    expect(place?.line).toBe("town.arriveOn:Sat, Dec 19|town.withLocal:11:05|15:35");
  });

  it("marks nothing before the forecast's first day or after its last", () => {
    const fromSunday = december.slice(1);
    const [before] = hourMarks(
      arrive(Date.UTC(2026, 11, 20)),
      labelled(-18000, fromSunday),
      t,
      zagreb,
    );
    expect(before).toMatchObject({ status: "before", mark: null });
    const [past] = hourMarks(arrive(Date.UTC(2027, 0, 8, 9, 40)), labelled(0, december), t, zagreb);
    expect(past).toEqual({
      status: "past",
      mark: null,
      line: "town.pastForecast:town.arriveOn:Fri, Jan 8|town.withLocal:10:40|09:40",
    });
  });

  it("marks no hour the day lacks, saying so", () => {
    // The forecast's last day ends at 15:00, as its far end can.
    const shortEnd = december.map((entry, index) =>
      index === december.length - 1 ? { ...entry, hours: hoursTo(15) } : entry,
    );
    const [late] = hourMarks(
      arrive(Date.UTC(2027, 0, 3, 19, 40)),
      labelled(0, shortEnd),
      t,
      zagreb,
    );
    expect(late).toEqual({
      status: "past",
      mark: null,
      line: "town.pastForecast:town.arriveOn:Sun, Jan 3|town.withLocal:20:40|19:40",
    });
    const [inTime] = hourMarks(
      arrive(Date.UTC(2027, 0, 3, 14, 40)),
      labelled(0, shortEnd),
      t,
      zagreb,
    );
    expect(inTime).toMatchObject({ status: "placed", mark: { date: "2027-01-03", hour: 15 } });
    // An hour missing inside the days is not past the forecast, just not there.
    const gap = december.map((entry, index) =>
      index === 0 ? { ...entry, hours: entry.hours.filter((row) => row.hour !== 9) } : entry,
    );
    const [missing] = hourMarks(arrive(Date.UTC(2026, 11, 19, 9, 10)), labelled(0, gap), t, zagreb);
    expect(missing).toEqual({
      status: "unplaced",
      mark: null,
      line: "town.arriveOn:Sat, Dec 19|town.withLocal:10:10|09:10",
    });
  });

  it("marks nothing without the forecast's offset, but still says when", () => {
    expect(hourMarks(arrive(arrival), labelled(null, december), t, zagreb)).toEqual([
      { status: "unplaced", mark: null, line: "town.arriveOn:Sat, Dec 19|10:40" },
    ]);
  });
});
