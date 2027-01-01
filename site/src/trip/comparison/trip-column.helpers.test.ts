import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import { columnView } from "@/trip/comparison/trip-column.helpers";

const t = createTranslator({ locale: "en", messages });
const now = new Date(2026, 11, 19, 9, 30);
const trip = (depart: string) =>
  `from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13&depart=${encodeURIComponent(depart)}`;
const actions = { retry: () => {}, refresh: () => {}, refreshing: false };
const idle = { status: "idle" as const, ...actions };

const column = (depart: string, move = vi.fn()) =>
  columnView(
    {
      number: 2,
      trip: trip(depart),
      selected: false,
      now,
      move,
      remove: () => {},
      plan: {
        routes: { status: "failed", error: "unavailable", ...actions },
        route: null,
        towns: idle,
        forecast: idle,
        heights: idle,
        stops: null,
        timeline: [],
        times: null,
        weather: null,
        departure: now.getTime(),
        timeZone: "UTC",
      },
    },
    t,
  );

describe("columnView", () => {
  it("shows a failed search in place of the summary, with Try again", () => {
    const view = column("2026-12-20T10:00");
    expect(view.lines).toBeNull();
    expect(view.notes).toEqual([
      expect.objectContaining({
        id: "blocking",
        action: expect.objectContaining({ text: "Try again" }),
      }),
    ]);
  });

  it("offers to move a trip already left to its next possible day, or says none is left", () => {
    const move = vi.fn();
    const left = column("2026-12-17T08:00", move).notes.find((note) => note.id === "departure");
    expect(left?.text).toBe("Already left");
    left?.action?.run?.();
    expect(move).toHaveBeenCalledWith(trip("2026-12-20T08:00"));
    const beyond = column("2027-03-01T10:00").notes.find((note) => note.id === "departure");
    expect(beyond?.text).toBe("Past the forecast");
  });
});
