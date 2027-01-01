import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/i18n/messages";
import { parseTrip } from "@/trip/address/trip-url";
import {
  COLUMN_ROWS,
  columnView,
  dayCells,
  selectRefusal,
  typedOverWaiting,
} from "@/trip/comparison/trip-column.helpers";

const t = createTranslator({ locale: "en", messages });
const now = new Date(2026, 11, 19, 9, 30);
const trip = (depart: string) =>
  `from=Zagreb%2CCroatia%2C45.81%2C15.98&to=Lisbon%2CPortugal%2C38.72%2C-9.13&depart=${encodeURIComponent(depart)}`;
const actions = { retry: () => {}, refresh: () => {}, refreshing: false };
const idle = { status: "idle" as const, ...actions };

const column = (
  depart: string,
  move = vi.fn(),
  select: { run: () => void; refused: string | null } | null = null,
  routesIn = false,
) =>
  columnView(
    {
      number: 2,
      trip: trip(depart),
      selected: false,
      now,
      move,
      remove: { run: () => {}, refused: null },
      select,
      use: () => {},
      days: [],
      edits: null,
      variant: null,
      plan: {
        routes: routesIn
          ? { status: "done", value: [], ...actions }
          : { status: "failed", error: "unavailable", ...actions },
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
  it("shows a failed search in place of the summary, with Try again, never holding the marks back", () => {
    const view = column("2026-12-20T10:00");
    expect(view.lines).toBeNull();
    expect(view.report).toEqual({ label: "Trip 2", loading: false, figures: null });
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

  it("keeps Select off, saying why, until the column's routes are in and its departure is ahead", () => {
    const select = { run: vi.fn(), refused: null };
    const refused = (depart: string, routesIn: boolean) =>
      column(depart, vi.fn(), select, routesIn).select?.refused?.text ?? null;
    expect(refused("2026-12-20T10:00", false)).toBe("Its routes aren't in yet");
    expect(refused("2026-12-17T10:00", true)).toBe("Move it to a day in the forecast first");
    expect(refused("2026-12-20T10:00", true)).toBeNull();
    const formSays = { run: vi.fn(), refused: "Find routes first" };
    expect(column("2026-12-20T10:00", vi.fn(), formSays, true).select?.refusedId).toBe(
      "select-refused-2",
    );
  });
});

describe("selectRefusal", () => {
  it("refuses while places are typed but not searched, or the trip shown waits for Find routes", () => {
    const shown = parseTrip(new URLSearchParams(trip("2026-12-20T10:00")));
    const other = parseTrip(new URLSearchParams("from=Rome%2CItaly%2C41.89%2C12.51"));
    const form = { draft: shown, waiting: null, settings: shown };
    expect(selectRefusal(form, t)).toBeNull();
    expect(selectRefusal({ ...form, draft: other }, t)).toBe(
      "Find routes or undo the places you changed first",
    );
    expect(selectRefusal({ draft: shown, waiting: shown, settings: other }, t)).toBe(
      "Find routes first",
    );
    expect(typedOverWaiting({ draft: other, waiting: shown, settings: shown })).toBe(true);
    expect(typedOverWaiting({ draft: shown, waiting: shown, settings: other })).toBe(false);
  });
});

describe("COLUMN_ROWS", () => {
  it("matches the rows the style files spell out", () => {
    expect(COLUMN_ROWS).toBe(28);
  });
});

describe("dayCells", () => {
  it("gives each day its own row, the days past the last row together in it", () => {
    const days = Array.from({ length: 16 }, (_, index) => ({ key: `day-${index + 1}` }));
    const cells = dayCells(days);
    expect(cells).toHaveLength(14);
    expect(cells[0]?.days).toEqual([{ key: "day-1" }]);
    expect(cells[13]?.days.map((day) => day.key)).toEqual(["day-14", "day-15", "day-16"]);
    expect(dayCells(days.slice(0, 3))).toHaveLength(3);
  });
});
