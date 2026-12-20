import { describe, expect, it } from "vitest";
import {
  allDays,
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
  withDayAdded,
  wrongHours,
} from "@/trip/drive-days.helpers";

/** Days keyed 0, 1, 2… holding `texts`. */
const typed = (...texts: string[]): DriveDay[] => texts.map((text, key) => ({ key, text }));
const texts = (days: DriveDay[]) => days.map((day) => day.text);

describe("committedDays", () => {
  it("gives the hours when every day holds a day's driving", () => {
    expect(committedDays(typed("4", "8.5", "3"))?.drive).toEqual([4, 8.5, 3]);
    expect(committedDays(typed("4", "8."))?.drive).toEqual([4, 8]);
    expect(committedDays([])).toEqual({ days: [], drive: [] });
  });

  it("shows the hours written, a decimal comma read as a point", () => {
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

describe("daysOnAddress", () => {
  it("keeps what is typed when the address arrives at it", () => {
    const days = typed("4", "8.0");
    expect(daysOnAddress(days, [4, 8])).toBe(days);
    const blank = typed("4", "");
    expect(daysOnAddress(blank, [4])).toBe(blank);
  });

  it("follows the address when it changes from outside, under new keys", () => {
    expect(daysOnAddress(typed("4", ""), [6])).toEqual([{ key: 2, text: "6" }]);
    expect(daysOnAddress(typed("4"), [])).toEqual([]);
  });

  it("keeps typing on when the editor's own pause write arrives", () => {
    const days = typed("10");
    expect(daysOnAddress(days, [1], [1])).toBe(days);
  });

  it("follows another change even after a pause write", () => {
    expect(daysOnAddress(typed("10"), [6], [1])).toEqual([{ key: 1, text: "6" }]);
  });
});

describe("pausedDrive", () => {
  it("answers the typed hours when they differ from the address", () => {
    expect(pausedDrive(typed("4", "8,5"), [8])).toEqual([4, 8.5]);
  });

  it("writes nothing new, blank or wrong while typing", () => {
    expect(pausedDrive(typed("8"), [8])).toBeNull();
    expect(pausedDrive(typed("4", ""), [8])).toBeNull();
    expect(pausedDrive(typed("20"), [8])).toBeNull();
  });
});

describe("withDayAdded", () => {
  it("adds a day as long as the last, or 8 h for the first", () => {
    expect(withDayAdded([])).toEqual([{ key: 0, text: "8" }]);
    expect(texts(withDayAdded(typed("4", "3")))).toEqual(["4", "3", "3"]);
    expect(texts(withDayAdded(typed("4", "8,5")))).toEqual(["4", "8,5", "8.5"]);
  });

  it("gives the new day a key no other day has", () => {
    const days = [
      { key: 3, text: "4" },
      { key: 1, text: "5" },
    ];
    expect(withDayAdded(days).at(-1)?.key).toBe(4);
  });

  it("adds 8 h when the last day isn't a day's driving", () => {
    expect(texts(withDayAdded(typed("4", "")))).toEqual(["4", "", "8"]);
    expect(texts(withDayAdded(typed("4", "abc")))).toEqual(["4", "abc", "8"]);
    expect(texts(withDayAdded(typed("4", "20")))).toEqual(["4", "20", "8"]);
  });

  it("stops at 14 days", () => {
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

describe("allDays", () => {
  it("is reached at 14 days, when no more can be added", () => {
    expect(allDays(typed(...Array(13).fill("4")))).toBe(false);
    expect(allDays(typed(...Array(14).fill("4")))).toBe(true);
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

  it("writes after a pause what differs from the address", () => {
    expect(pausedDayHours(base, 2, "1", [8])).toEqual([8, 1, 8]);
    expect(pausedDayHours(base, 2, "1", [8, 1, 8])).toBeNull();
  });

  it("writes nothing unfocused, untyped or blank", () => {
    expect(pausedDayHours(null, 2, "1", [8])).toBeNull();
    expect(pausedDayHours(base, 2, null, [8])).toBeNull();
    expect(pausedDayHours({ drive: [8], days: 1 }, 1, "", [8])).toBeNull();
  });
});
