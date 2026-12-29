import { describe, expect, it } from "vitest";
import {
  committedDays,
  type DriveDay,
  dayHoursChange,
  dayHoursWrite,
  daysOnAddress,
  daysPastListed,
  driveDaysOf,
  pausedDayHours,
  pausedDrive,
  sameDrive,
  spreadDrive,
  spreadOutcome,
  travelDaysOf,
  withDayAdded,
  wrongHours,
  wrongTravelDays,
} from "@/trip/days/drive-days.helpers";

/** Days keyed 0, 1, 2… holding `texts`. */
const typed = (...texts: string[]): DriveDay[] => texts.map((text, key) => ({ key, text }));
const texts = (days: DriveDay[]) => days.map((day) => day.text);

describe("committedDays", () => {
  it("gives the hours when every day holds a day's driving, shown as written with a decimal point", () => {
    expect(committedDays(typed("4", "8.5", "3"))?.drive).toEqual([4, 8.5, 3]);
    expect(committedDays(typed("4", "8."))?.drive).toEqual([4, 8]);
    expect(committedDays([])).toEqual({ days: [], drive: [] });
    expect(committedDays(typed("8,5", "8."))?.days).toEqual(typed("8.5", "8"));
  });

  it("drops blank days rather than holding the others back, keeping each day's key", () => {
    expect(committedDays(typed("4", "", "3"))).toEqual({
      days: [
        { key: 0, text: "4" },
        { key: 2, text: "3" },
      ],
      drive: [4, 3],
    });
    expect(committedDays(typed(" "))).toEqual({ days: [], drive: [] });
  });

  it("gives nothing while a day holds text that isn't a day's driving", () => {
    for (const wrong of ["7.25", "0", "17", "4h"]) {
      expect(committedDays(typed("4", "", wrong))).toBeNull();
    }
  });
});

describe("wrongHours", () => {
  it("flags typed text that isn't a day's driving, but not blank or half-typed text", () => {
    expect(["20", "0", "7.25", "x", "4h"].map(wrongHours)).toEqual([true, true, true, true, true]);
    expect(["", " ", "8.", "8,5", "16", "0.5"].map(wrongHours)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });
});

describe("travelDaysOf and wrongTravelDays", () => {
  it("takes a whole 1 to 14 days, flagging other text but not blank", () => {
    expect([" 2 ", "1", "14"].map(travelDaysOf)).toEqual([2, 1, 14]);
    expect(["0", "15", "2.5", "x"].map(wrongTravelDays)).toEqual([true, true, true, true]);
    expect(wrongTravelDays(" ")).toBe(false);
  });
});

describe("daysOnAddress", () => {
  it("keeps what is typed when the address arrives at it or at the editor's own pause write", () => {
    const days = typed("4", "8.0");
    expect(daysOnAddress(days, [4, 8])).toBe(days);
    const blank = typed("4", "");
    expect(daysOnAddress(blank, [4])).toBe(blank);
    const paused = typed("10");
    expect(daysOnAddress(paused, [1], [1])).toBe(paused);
  });

  it("follows the address when it changes from outside, under new keys, even after a pause write", () => {
    expect(daysOnAddress(typed("4", ""), [6])).toEqual([{ key: 2, text: "6" }]);
    expect(daysOnAddress(typed("4"), [])).toEqual([]);
    expect(daysOnAddress(typed("10"), [6], [1])).toEqual([{ key: 1, text: "6" }]);
  });
});

describe("pausedDrive", () => {
  it("answers the typed hours when they differ from the address, nothing new, blank or wrong", () => {
    expect(pausedDrive(typed("4", "8,5"), [8])).toEqual([4, 8.5]);
    expect(pausedDrive(typed("8"), [8])).toBeNull();
    expect(pausedDrive(typed("4", ""), [8])).toBeNull();
    expect(pausedDrive(typed("20"), [8])).toBeNull();
  });
});

describe("withDayAdded", () => {
  it("adds a day as long as the last under a new key, or 8 h for the first or a wrong last", () => {
    expect(withDayAdded([])).toEqual([{ key: 0, text: "8" }]);
    expect(texts(withDayAdded(typed("4", "8,5")))).toEqual(["4", "8,5", "8.5"]);
    expect(texts(withDayAdded(typed("4", "")))).toEqual(["4", "", "8"]);
    expect(texts(withDayAdded(typed("4", "20")))).toEqual(["4", "20", "8"]);
    const days = [
      { key: 3, text: "4" },
      { key: 1, text: "5" },
    ];
    expect(withDayAdded(days).at(-1)?.key).toBe(4);
  });

  it("stops at 14 days", () => {
    expect(withDayAdded(typed(...Array(13).fill("4")))).toHaveLength(14);
    const full = driveDaysOf(Array.from({ length: 14 }, () => 5));
    expect(withDayAdded(full)).toBe(full);
  });
});

describe("sameDrive and daysPastListed", () => {
  it("compares hours day by day", () => {
    expect(sameDrive([4, 8], [4, 8])).toBe(true);
    expect(sameDrive([4, 8], [4])).toBe(false);
    expect(sameDrive(null, [])).toBe(false);
  });

  it("counts the days the last repeats for, none when the trip takes no more than listed", () => {
    expect(daysPastListed([4, 8], 5)).toBe(3);
    expect(daysPastListed([4, 8], 2)).toBe(0);
    expect(daysPastListed([4, 8], 1)).toBe(0);
    expect(daysPastListed([], 5)).toBe(0);
  });
});

describe("dayHoursChange", () => {
  it("fills earlier days with the last value and keeps later days' hours", () => {
    expect(dayHoursChange([8], 3, 5)).toEqual([8, 8, 5, 8]);
    expect(dayHoursChange([4, 8, 3], 2, 6)).toEqual([4, 6, 3]);
    expect(dayHoursChange([8], 1, 5)).toEqual([5, 8]);
  });

  it("keeps the days the change adds to the trip as the other days, from its last day", () => {
    // Two days of 8 h; day 2 set to 2 h may add a third day, which drives 8 h, not 2.
    expect(dayHoursChange([8], 2, 2)).toEqual([8, 2, 8]);
    // Day 2 holds the last entry: the days after it keep its old value.
    expect(dayHoursChange([8, 6], 2, 2)).toEqual([8, 2, 6]);
  });

  it("lets day 14 set every later day, as the address keeps 14", () => {
    expect(dayHoursChange([8], 14, 5)).toEqual([...Array(13).fill(8), 5]);
    expect(dayHoursChange([8], 15, 5)).toBeNull();
  });
});

describe("dayHoursWrite", () => {
  it("writes day 1's entry for every day on a trip of one day, blank driving without stops", () => {
    const one = (drive: number[]) => ({ drive, days: 1 });
    expect(dayHoursWrite(one([]), 1, "4")).toEqual([4]);
    expect(dayHoursWrite(one([8]), 1, "4,5")).toEqual([4.5]);
    // Days the trip may take later drive the same, as the input's label says.
    expect(dayHoursWrite(one([4, 8, 3]), 1, "6")).toEqual([6]);
    expect(dayHoursWrite(one([8]), 1, " ")).toEqual([]);
    expect(dayHoursWrite(one([8]), 1, "20")).toBeNull();
  });

  it("sets every day from any day of a trip driven without stops", () => {
    expect(dayHoursWrite({ drive: [], days: 3 }, 2, "6")).toEqual([6]);
    expect(dayHoursWrite({ drive: [], days: 3 }, 2, "")).toEqual([]);
  });

  it("sets its own day otherwise, writing nothing for blank", () => {
    const base = { drive: [8], days: 2 };
    expect(dayHoursWrite(base, 2, "1")).toEqual([8, 1, 8]);
    // Worked out from the hours on focus, not those its own write since gave the trip.
    expect(dayHoursWrite(base, 2, "1.5")).toEqual([8, 1.5, 8]);
    expect(dayHoursWrite(base, 2, "")).toBeNull();
    expect(dayHoursWrite(base, 2, "x")).toBeNull();
  });
});

describe("pausedDayHours", () => {
  const base = { drive: [8], days: 2 };

  it("writes after a pause what differs from the address, nothing unfocused, untyped or blank", () => {
    expect(pausedDayHours(base, 2, "1", [8])).toEqual([8, 1, 8]);
    expect(pausedDayHours(base, 2, "1", [8, 1, 8])).toBeNull();
    expect(pausedDayHours(null, 2, "1", [8])).toBeNull();
    expect(pausedDayHours(base, 2, null, [8])).toBeNull();
    expect(pausedDayHours({ drive: [8], days: 1 }, 1, "", [8])).toBeNull();
  });
});

describe("spreadDrive", () => {
  it("takes the fewest hours that fit the days, from the share rounded down, or none past 16 h", () => {
    const hour = 3600;
    // Nights snap to towns: 8 h a day over a 24 h trip ends short of the end on day 3.
    const snapping = ([hours = 0]: number[]) => (hours === 8 ? 4 : Math.ceil(24 / hours));
    expect(spreadDrive(24 * hour, 3, snapping)).toEqual({ drive: [8.5, 8.5, 8.5], days: 3 });
    // 10 h over 6 days: 1.5 h fits, where the share rounded up to 2 h would take 5 days.
    const short = ([hours = 0]: number[]) => (hours === 1.5 ? 6 : Math.ceil(10 / hours));
    expect(spreadDrive(10 * hour, 6, short)).toEqual({ drive: Array(6).fill(1.5), days: 6 });
    // Sparse towns stretch 6 h days into 2 over 18 h, where 5.5 h still makes the 3 asked.
    const sparse = ([hours = 0]: number[]) => (hours >= 6 ? 2 : hours >= 5 ? 3 : 4);
    expect(spreadDrive(18 * hour, 3, sparse)).toEqual({ drive: [5.5, 5.5, 5.5], days: 3 });
    // A route too short for the days asked takes fewer.
    expect(spreadDrive(hour, 3, () => 1)).toEqual({ drive: [0.5], days: 1 });
    expect(spreadDrive(100 * hour, 3, () => 4)).toBeNull();
  });
});

describe("spreadOutcome", () => {
  const hour = 3600;
  const trip = (hours: number, nights: number[] = []) => ({
    stops: [{ seconds: 0 }, { seconds: hours * hour }],
    nights,
    dayCount: ([each = 1]: number[]) => Math.ceil(hours / each),
  });

  it("writes the hours, cutting the leaving times past the days taken, or says why not", () => {
    expect(spreadOutcome(trip(24), 3, ["07:00", null, "08:00"])).toEqual({
      change: { drive: [8, 8, 8], leaveAt: ["07:00"] },
      outcome: null,
    });
    // Fewer days on a route too short for more, the leaving times going with them.
    expect(spreadOutcome(trip(1), 4, ["07:00"])).toEqual({
      change: { drive: [0.5, 0.5], leaveAt: ["07:00"] },
      outcome: { kind: "fewer", days: 2, short: true },
    });
    expect(spreadOutcome(trip(24, [3, 9]), 2, []).outcome).toEqual({ kind: "nights", min: 3 });
    expect(spreadOutcome(trip(60, [3]), 3, []).outcome).toEqual({
      kind: "tooFew",
      days: 3,
      between: true,
    });
  });
});
