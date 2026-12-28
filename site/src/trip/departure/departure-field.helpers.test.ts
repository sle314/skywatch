import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import {
  dayOneDeparture,
  departureHint,
  departureOnAddress,
  departureOnDate,
  departureOnLeave,
  departureReasonDropped,
  departureToKeep,
  departureTyped,
  leaveAtWith,
  UNTOUCHED,
} from "@/trip/departure/departure-field.helpers";

const t = createTranslator({ locale: "en", messages });

// The departure window every test below types within, unless it means to type outside it.
const WINDOW = { min: "2026-12-19T00:00", max: "2027-01-04T00:00" };

describe("the departure field", () => {
  const at = (time: string) => `2026-12-20T${time}`;
  const typed = (...times: string[]) =>
    times.reduce((field, time) => departureTyped(field, time, WINDOW), UNTOUCHED);

  it("keeps what is typed while its writes reach the address one by one", () => {
    // 09:00 then 09:30 typed; the address reaches 09:00 first.
    const late = departureOnAddress(typed(at("09:00"), at("09:30")), at("09:00"));
    expect(late.draft).toBe(at("09:30"));
    // A route card picked now writes 09:30, not the 09:00 the address shows.
    expect(departureToKeep(late, at("09:00"), WINDOW)).toBe(at("09:30"));
    expect(departureOnAddress(late, at("09:30"))).toEqual(UNTOUCHED);
    // From 08:00, 09:00 then 08:00 typed: 09:00 lands first, then 08:00.
    const back = departureOnAddress(typed(at("09:00"), at("08:00")), at("09:00"));
    expect(back.draft).toBe(at("08:00"));
    expect(departureOnAddress(back, at("08:00"))).toEqual(UNTOUCHED);
    // Half-typed while the last time written lands.
    const settled = departureOnAddress(typed(at("09:00"), ""), at("09:00"));
    expect(settled).toEqual({ draft: "", written: [], refused: null });
    expect(departureToKeep(settled, at("09:00"), WINDOW)).toBe(at("09:00"));
    // Set from day 1's time: a later day's time changed meanwhile writes 06:00, not the 08:00
    // the address still shows.
    const set = departureTyped(UNTOUCHED, at("06:00"), WINDOW);
    expect(departureToKeep(set, at("08:00"), WINDOW)).toBe(at("06:00"));
    expect(departureOnAddress(set, at("06:00"))).toEqual(UNTOUCHED);
  });

  it("follows the address when nothing is typed, or a change comes from outside mid-typing", () => {
    // The default departure moves on with the clock, or a link brings another.
    expect(departureOnAddress(UNTOUCHED, at("11:00"))).toEqual(UNTOUCHED);
    expect(departureToKeep(UNTOUCHED, null, WINDOW)).toBeNull();
    expect(departureToKeep(UNTOUCHED, at("07:00"), WINDOW)).toBe(at("07:00"));
    // Batched into no change of the address, then a link brings 07:00.
    const link = departureOnAddress(typed(at("09:00"), at("08:00")), at("07:00"));
    expect(link).toEqual(UNTOUCHED);
    expect(departureToKeep(link, at("07:00"), WINDOW)).toBe(at("07:00"));
    expect(departureOnAddress(typed(at("09:00"), ""), at("07:00"))).toEqual(UNTOUCHED);
  });

  it("writes only whole times within the window, keeping the address's over others", () => {
    expect(typed(at("09:00"), "", at("9")).written).toEqual([at("09:00")]);
    expect(departureTyped(UNTOUCHED, "1999-12-20T10:00", WINDOW).written).toEqual([]);
    expect(departureTyped(UNTOUCHED, "2027-02-01T10:00", WINDOW).written).toEqual([]);
    expect(departureTyped(UNTOUCHED, WINDOW.max, WINDOW).written).toEqual([WINDOW.max]);
    expect(departureToKeep(typed("2027-02-01T10:00"), at("07:00"), WINDOW)).toBe(at("07:00"));
  });

  it("puts back the last time written, or the address's, when left half-typed or outside the window", () => {
    expect(departureOnLeave(typed(""), WINDOW).draft).toBeNull();
    expect(departureOnLeave(typed(at("9")), WINDOW).draft).toBeNull();
    expect(departureOnLeave(typed("2026-02-31T10:00"), WINDOW).draft).toBeNull();
    expect(departureOnLeave(typed(at("09:00"), ""), WINDOW).draft).toBe(at("09:00"));
    expect(departureOnLeave(typed(at("09:30")), WINDOW).draft).toBe(at("09:30"));
    expect(departureOnLeave(typed(at("09:00"), "2027-02-01T10:00"), WINDOW).draft).toBe(
      at("09:00"),
    );
    expect(departureOnLeave(UNTOUCHED, WINDOW)).toEqual(UNTOUCHED);
  });

  it("says why once the field is left, and keeps the reason until a time is taken", () => {
    // Chromium reports year 0002, 0020, 0202 on the way to 2026.
    const typing = typed(at("09:00"), "0002-12-20T09:00", "0020-12-20T09:00", "");
    expect(typing.refused).toBeNull();
    expect(departureOnLeave(typing, WINDOW).refused).toBe("incomplete");
    expect(departureOnLeave(typed("2026-02-31T10:00"), WINDOW).refused).toBe("incomplete");
    const left = departureOnLeave(typed(at("09:00"), "2027-02-01T10:00"), WINDOW);
    expect(left.refused).toBe("outside");
    // Its own write landing, typing on, or leaving again keep it.
    const landed = departureOnAddress(left, at("09:00"));
    expect(landed.refused).toBe("outside");
    expect(departureTyped(landed, "", WINDOW).refused).toBe("outside");
    expect(departureOnLeave(landed, WINDOW).refused).toBe("outside");
    expect(departureTyped(landed, at("10:00"), WINDOW).refused).toBeNull();
    // A change from outside clears it with everything else.
    expect(departureOnAddress(left, at("07:00"))).toEqual(UNTOUCHED);
  });

  it("drops the reason, and only it, once the settings fold or open again", () => {
    const left = departureOnLeave(typed(at("09:00"), "2027-02-01T10:00"), WINDOW);
    expect(departureReasonDropped(left)).toEqual({ ...left, refused: null });
    const field = typed(at("09:00"));
    expect(departureReasonDropped(field)).toBe(field);
  });
});

describe("departureHint", () => {
  it("says why the departure was put back, naming the window for a time outside it", () => {
    // The window is read and written in the same zone, so its bounds read the same anywhere.
    expect(departureHint({ ...UNTOUCHED, refused: "outside" }, WINDOW, t)).toBe(
      "That time is outside the forecast, so the departure stays as it was. Choose one from Sat, Dec 19, 00:00 to Mon, Jan 4, 00:00.",
    );
    expect(departureHint({ ...UNTOUCHED, refused: "incomplete" }, WINDOW, t)).toBe(
      "That isn't a whole date and time, so the departure stays as it was.",
    );
    expect(departureHint(UNTOUCHED, WINDOW, t)).toBeNull();
  });
});

describe("departureOnDate", () => {
  it("moves the departure to a date keeping its time, null when nothing changes", () => {
    expect(departureOnDate("2026-12-22", "2026-12-21T07:30", "2026-12-20T09:00")).toBe(
      "2026-12-22T07:30",
    );
    expect(departureOnDate("2026-12-22", null, "2026-12-20T09:00")).toBe("2026-12-22T09:00");
    expect(departureOnDate("2026-12-20", null, "2026-12-20T09:00")).toBeNull();
    expect(departureOnDate("", null, "2026-12-20T09:00")).toBeNull();
  });
});

describe("dayOneDeparture", () => {
  it("moves the departure being edited within its date, not the one shown", () => {
    // The field holds the 21st, the address still the 20th.
    expect(dayOneDeparture("07:30", "2026-12-21T09:00", "2026-12-20T09:00")).toBe(
      "2026-12-21T07:30",
    );
    expect(dayOneDeparture("07:30", null, "2026-12-20T09:00")).toBe("2026-12-20T07:30");
  });

  it("is null when the departure being edited is already at that time, or for one that isn't HH:MM", () => {
    expect(dayOneDeparture("09:00", "2026-12-21T09:00", "2026-12-20T07:30")).toBeNull();
    expect(dayOneDeparture("09:00", null, "2026-12-20T09:00")).toBeNull();
    expect(dayOneDeparture("9", null, "2026-12-20T09:00")).toBeNull();
  });
});

describe("leaveAtWith", () => {
  it("sets a later day's time by its number, dropping trailing blanks and times that aren't HH:MM", () => {
    expect(leaveAtWith([], 3, "06:00", null, 4)).toEqual([null, "06:00"]);
    expect(leaveAtWith([null, "06:00"], 3, null, null, 4)).toEqual([]);
    expect(leaveAtWith(["07:00"], 3, "06:00", null, 4)).toEqual(["07:00", "06:00"]);
    expect(leaveAtWith(["07:00"], 2, "7 am", null, 4)).toEqual(["07:00"]);
    expect(leaveAtWith(["07:00"], 3, "24:00", null, 4)).toEqual(["07:00"]);
  });

  it("keeps the stored departure's time of day as blank, so the day follows the departure", () => {
    expect(leaveAtWith(["07:00"], 2, "10:00", "2026-12-20T10:00", 4)).toEqual([]);
    expect(leaveAtWith([], 2, "10:00", null, 4)).toEqual(["10:00"]);
  });

  it("drops the times of days past the trip's, as they would move to another stretch", () => {
    // Days 4 and 5 kept from when the trip was longer; it has 3 days now.
    expect(leaveAtWith(["07:00", null, "05:00", "09:00"], 2, "06:00", null, 3)).toEqual(["06:00"]);
  });
});
