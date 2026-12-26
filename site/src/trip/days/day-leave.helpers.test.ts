import { describe, expect, it } from "vitest";
import { dayLeavePending, pausedDayLeave } from "@/trip/days/day-leave.helpers";

describe("dayLeavePending", () => {
  it("writes a new time, and a cleared field as the departure's", () => {
    expect(dayLeavePending("06:30", false, "08:00")).toEqual({ value: "06:30" });
    expect(dayLeavePending("", false, "08:00")).toEqual({ value: null });
  });

  it("writes nothing for the time held, nothing typed, or a time half typed", () => {
    expect(dayLeavePending("08:00", false, "08:00")).toBeNull();
    expect(dayLeavePending(null, false, "08:00")).toBeNull();
    expect(dayLeavePending("", true, "08:00")).toBeNull();
  });
});

describe("pausedDayLeave", () => {
  it("writes a new time, but never a cleared field", () => {
    expect(pausedDayLeave("06:30", false, "08:00")).toEqual({ value: "06:30" });
    expect(pausedDayLeave("", false, "08:00")).toBeNull();
    expect(pausedDayLeave("", true, "08:00")).toBeNull();
    expect(pausedDayLeave("08:00", false, "08:00")).toBeNull();
  });
});
