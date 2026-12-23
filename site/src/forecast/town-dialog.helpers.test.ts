import { describe, expect, it } from "vitest";
import {
  dialogEntry,
  isDialogEntry,
  offsetLabel,
  type TownOpening,
  townDays,
  townDialogView,
} from "@/forecast/town-dialog.helpers";
import { laterDate } from "@/i18n/format";
import type { DayForecast } from "@/weather/types";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key}:${Object.values(values).join("|")}` : key;
const forecastDays = (count: number): DayForecast[] =>
  Array.from({ length: count }, (_, index) => ({
    date: laterDate("2026-12-19", index),
    periods: [],
    hours: [],
  }));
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
  const forecast = (utcOffsetSeconds: number | null) => ({
    utcOffsetSeconds,
    timeZone: null,
    days: [],
  });

  it("names the town and its country", () => {
    expect(townDialogView(opening, null, 3600, t)).toEqual({
      title: "Lisbon",
      country: "Portugal",
      hoursNote: null,
    });
  });

  it("notes the town's clock only when it differs from the viewer's", () => {
    expect(townDialogView(opening, forecast(0), 3600, t).hoursNote).toBe("town.hoursIn:UTC");
    expect(townDialogView(opening, forecast(3600), 3600, t).hoursNote).toBeNull();
    expect(townDialogView(opening, forecast(null), 3600, t).hoursNote).toBeNull();
  });
});
