import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import { tripSettings } from "@/trip/address/trip-url";
import { columnEdits } from "@/trip/comparison/column-edits.helpers";

const t = createTranslator({ locale: "en", messages });
const now = new Date(2026, 11, 19, 9, 30);
const settings = tripSettings(
  "from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13&depart=2026-12-19T10%3A00",
);

const edits = (write = vi.fn()) => ({
  write,
  edits: columnEdits(
    { settings, depart: "2026-12-19T10:00", placed: null, viaPlaces: [], dayCount: 2 },
    now,
    write,
    t,
  ),
});

describe("columnEdits", () => {
  it("moves day 1's time within the forecast, and refuses one outside it, writing nothing", () => {
    const { write, edits: first } = edits();
    expect(first.changeLeave(1, "12:00")).toBeNull();
    expect(write).toHaveBeenLastCalledWith({ ...settings, depart: "2026-12-19T12:00" });
    const { write: none, edits: early } = edits();
    expect(early.changeLeave(1, "00:00")).toMatch(/^That time is outside the forecast/);
    expect(none).not.toHaveBeenCalled();
  });

  it("writes a later day's leaving time and the hours, and nothing for an unchanged time", () => {
    const { write, edits: later } = edits();
    later.changeLeave(2, "08:00");
    expect(write).toHaveBeenLastCalledWith({ ...settings, leaveAt: ["08:00"] });
    later.hours.change([6, 6]);
    expect(write).toHaveBeenLastCalledWith({ ...settings, drive: [6, 6] });
    write.mockClear();
    later.changeLeave(2, null);
    expect(write).not.toHaveBeenCalled();
  });
});
